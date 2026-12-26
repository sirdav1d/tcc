import "server-only";
import { SALES_FRAMEWORK } from "@/constants/sales-framework";
import { readJourneyV2 } from "@/lib/supabase/journey-store";
import { SimulationStateConflict } from "@/lib/supabase/simulation-store";
import { buildLeadIdentity, buildSimulationPersonaContext } from "@/helpers/game/personas";
import { createPedagogyScenario, drawLeadMismatch } from "@/helpers/game/scenarios";
import { evaluateLevelEvidence } from "@/helpers/game/evidence";
import { levelOneConversation, levelOneDecision } from "@/helpers/game/level-one-decision";
import { EMPTY_DIAGNOSIS_PROGRESS } from "@/helpers/game/diagnosis-turn";
import { PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION } from "@/constants/pedagogy";
import { applyOutcomeToJourney, evaluateSdrInput } from "@/helpers/game/pedagogy";
import { getPrimaryAiModelName } from "@/lib/ai/model";
import { simulateLeadResponse } from "@/lib/ai/simulator";
import { classifyLevelOneIntents } from "@/lib/ai/level-one";
import { simulateLevelTwoTurn } from "@/lib/ai/level-two-turn";
import { reserveSimulationTurn, getPreviousSimulationLead, freezeSimulationPersona, commitSimulationTurn, failSimulationTurn } from "@/lib/supabase/simulation-store";
import { admitSimulationFallback, admitSimulationReply, cancelUninvokedAiAttempt } from "@/lib/supabase/ai-attempts";
import { createXapiStatement } from "@/lib/telemetry/xapi";
import { playerVisibleTurn } from "@/helpers/simulation/outcome";
import type { CurrentActor } from "@/types/auth";
import type { DiSCProfile, SimulationInput, SimulationEvaluation } from "@/types/domain";
import type { ReservedSimulationTurn, TurnRequest, TurnResult, SimulationPersonaContext, AiTurnAdmission } from "@/types/simulation";
import type { DiagnosisProgress, DiagnosisStage, LevelOneIntents } from "@/types/pedagogy";

const defaults = { readJourneyV2, reserveSimulationTurn, getPreviousSimulationLead, freezeSimulationPersona, commitSimulationTurn, failSimulationTurn,
  simulateLeadResponse, simulateLevelTwoTurn, classifyLevelOneIntents, admitSimulationFallback, admitSimulationReply, cancelUninvokedAiAttempt, getPrimaryAiModelName,
  now: () => performance.now() };
export type SimulationTurnDependencies = typeof defaults;
type LevelAssessment = ReturnType<typeof evaluateLevelEvidence>;
type Prepared = { kind: "ready"; actor: CurrentActor; input: TurnRequest; reservation: ReservedSimulationTurn;
  startedAt: number } | { kind: "replay"; result: TurnResult; startedAt: number };

export async function prepareSimulationTurn(turn: { actor: CurrentActor; input: TurnRequest }, dependencies = defaults): Promise<Prepared> {
  const startedAt = dependencies.now();
  const journey=await dependencies.readJourneyV2(turn.actor);
  if(journey.currentLevel===0 || (journey.phase!=="simulation" && journey.phase!=="boss")) throw new SimulationStateConflict(null,journey.version);
  const reservation = await dependencies.reserveSimulationTurn(turn.actor, turn.input, dependencies.getPrimaryAiModelName(turn.input.kind));
  if (reservation.kind === "replay") return { ...reservation, startedAt };
  return { kind: "ready", ...turn, reservation, startedAt };
}

export async function runSimulationTurn(prepared: Prepared, dependencies = defaults,
  onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void>, abortSignal?: AbortSignal
): Promise<{ kind: "committed"; result: TurnResult }> {
  if (prepared.kind === "replay") return { kind: "committed", result: playerVisibleTurn(prepared.result) };
  const { actor, reservation: turn } = prepared;
  const state = { invocationStarted: false };
  try {
    abortSignal?.throwIfAborted();
    const personaContext = await resolvePersona(prepared, dependencies);
    const { input, deterministic, assessment, admission } = await gatherTurnInputs(prepared, personaContext, dependencies, state, abortSignal);
    abortSignal?.throwIfAborted();
    const { evaluation, levelTwo } = await respondToTurn({ prepared, input, personaContext, deterministic, admission, dependencies, abortSignal, onPartial });
    abortSignal?.throwIfAborted();
    const committedInput = input.levelId === 1 && !evaluation.promptInjectionDetected
      ? { ...input, disclosedFactIds: evaluation.disclosedFactIds ?? [] } : input;
    const committedAssessment = input.levelId === 1 && !evaluation.promptInjectionDetected
      ? assessTurn(committedInput, turn) : assessment;
    const result = await dependencies.commitSimulationTurn(actor, {
      terminalOutcome: terminalOutcome(evaluation), turnId: turn.turnId, expectedJourneyVersion: turn.journey.version, expectedStateVersion: turn.attempt.stateVersion,
      evaluation, journey: applyOutcomeToJourney(turn.journey, input.levelId, evaluation), pedagogyState: nextPedagogyState(committedInput, turn, evaluation, committedAssessment, levelTwo?.progress),
      telemetry: ["evaluated-turn", ...evaluation.telemetryVerbs].map((verb) => buildTurnTelemetry(prepared, evaluation, verb, personaContext.persona.disc, levelTwo)),
    });
    return { kind: "committed", result: playerVisibleTurn(result) };
  } catch (error) {
    if (!state.invocationStarted) await dependencies.cancelUninvokedAiAttempt(attemptContext(prepared)).catch(() => undefined);
    await dependencies.failSimulationTurn(actor, turn.turnId).catch(() => undefined);
    throw error;
  }
}
// A button asks nothing; with no intents the turn would be read by phrases instead of the company's criteria.
const NO_INTENTS: LevelOneIntents = { asked: [], decision: "none", reason: "none", respectful: true };
type TurnInputs = { input: SimulationInput; deterministic: SimulationEvaluation; assessment?: LevelAssessment;
  admission: { preadmitted?: AiTurnAdmission; revealedFactIds?: string[]; admitReply?: (model: string) => Promise<AiTurnAdmission> } };
async function gatherTurnInputs(prepared: Extract<Prepared, { kind: "ready" }>, personaContext: SimulationPersonaContext, dependencies: SimulationTurnDependencies,
  state: { invocationStarted: boolean }, abortSignal?: AbortSignal): Promise<TurnInputs> {
  const turn = prepared.reservation;
  const base = buildInput(prepared, personaContext.persona);
  assertLevelOneIcp(base, turn);
  assertTurnFitsConversation(base, turn);
  const baseEvaluation = evaluateSdrInput(base);
  const willInvoke = process.env.AI_LIVE_MODE === "true" && turn.model !== "deterministic-fallback" && !baseEvaluation.promptInjectionDetected && !levelOneDecision(base.turnKind);
  if (!willInvoke) await dependencies.cancelUninvokedAiAttempt(attemptContext(prepared));
  abortSignal?.throwIfAborted();
  state.invocationStarted = willInvoke;
  if (willInvoke && base.levelId === 1) return prepareLevelOneTurn(prepared, base, dependencies, abortSignal);
  return { input: base, deterministic: baseEvaluation, admission: { preadmitted: { turnId: turn.turnId, attemptId: turn.attemptId, model: turn.model } } };
}
function assertLevelOneIcp(input: SimulationInput, turn: ReservedSimulationTurn) {
  const missingFacts = input.levelId === 1 ? !input.scenario?.icp : input.levelId === 2 && !input.scenario?.leadCase;
  if (missingFacts) throw new SimulationStateConflict(turn.attempt, turn.journey.version);
}
// A decision belongs to a level one conversation that has ended; a message, to one that has not.
function assertTurnFitsConversation(input: SimulationInput, turn: ReservedSimulationTurn) {
  if (levelOneConversation(turn.attempt).closed !== (levelOneDecision(input.turnKind) !== null)) throw new SimulationStateConflict(turn.attempt, turn.journey.version);
}
function admitFallbackFor(prepared: Extract<Prepared, { kind: "ready" }>, dependencies: SimulationTurnDependencies) {
  return (model: string) => dependencies.admitSimulationFallback({ ...attemptContext(prepared), attemptId: crypto.randomUUID(), model }, prepared.reservation.turnId);
}
// A second call of the same turn may use the same model again.
function admitSecondCallFor(prepared: Extract<Prepared, { kind: "ready" }>, dependencies: SimulationTurnDependencies) {
  return (model: string) => dependencies.admitSimulationReply({ ...attemptContext(prepared), attemptId: crypto.randomUUID(), model }, prepared.reservation.turnId);
}
// The reservation's pre-admitted attempt is consumed by classification, so the Level 1 reply admits its own attempt.
async function prepareLevelOneTurn(prepared: Extract<Prepared, { kind: "ready" }>, base: SimulationInput, dependencies: SimulationTurnDependencies, abortSignal?: AbortSignal) {
  const { turnId, attemptId, model } = prepared.reservation;
  const classifyOptions = { actor: prepared.actor, abortSignal, preadmitted: { turnId, attemptId, model },
    admitFallback: admitFallbackFor(prepared, dependencies) };
  const input = { ...base, intents: (await dependencies.classifyLevelOneIntents(base, classifyOptions)).intents };
  const assessment = assessTurn(input, prepared.reservation);
  return { input, assessment, deterministic: evaluateSdrInput(input),
    admission: { revealedFactIds: assessment.revealedFactIds,
      admitReply: admitSecondCallFor(prepared, dependencies) } };
}
function attemptContext(prepared: Extract<Prepared, { kind: "ready" }>) {
  return { actor: prepared.actor, attemptId: prepared.reservation.attemptId, model: prepared.reservation.model,
    activity: "simulation" as const, sessionId: prepared.input.sessionId };
}
function buildInput(prepared: Extract<Prepared, { kind: "ready" }>, contact: { name: string; role: string }): SimulationInput {
  const { actor, reservation: turn } = prepared;
  const scenario = turn.context.scenarioSnapshot;
  const state = turn.context.pedagogyState;
  const exercise = state.scenario ?? createPedagogyScenario({ seed: scenario.seed, levelId: turn.attempt.levelId,
    phase: turn.attempt.phase, mismatch: drawLeadMismatch({ seed: scenario.seed, phase: turn.attempt.phase, journey: turn.journey }),
    tenantConfig: scenario.tenantConfig, createdAt: turn.attempt.serverNow, contact });
  return { tenant: actor.tenant, user: actor.user, tenantConfig: { ...scenario.tenantConfig,
    tenantId: actor.tenant.id, salesFramework: SALES_FRAMEWORK, updatedAt: scenario.tenantConfig.version },
    journey: turn.journey, levelId: turn.attempt.levelId, phase: turn.attempt.phase,
    sessionId: turn.attempt.id, message: prepared.input.message, crmState: turn.crmSnapshot, confirmedHistory: turn.attempt.messages,
    sourceTurnId: turn.turnId, scenario: exercise, previousEvidence: state.evidence,
    diagnosis: state.diagnosis ?? EMPTY_DIAGNOSIS_PROGRESS, turnKind: prepared.input.kind ?? "message",
    ...(levelOneDecision(prepared.input.kind) ? { intents: NO_INTENTS } : {}),
    revealedSummary: JSON.stringify({ revealedFactIds: state.revealedFactIds }),
  };
}
async function resolvePersona(prepared: Extract<Prepared, { kind: "ready" }>, dependencies: SimulationTurnDependencies): Promise<SimulationPersonaContext> {
  const { actor, reservation: turn } = prepared;
  const { seed, persona: frozen } = turn.context.scenarioSnapshot;
  if (frozen) return frozen;
  const { levelId, phase } = turn.attempt;
  const previous = await dependencies.getPreviousSimulationLead(actor, { levelId, sessionId: turn.attempt.id });
  const lead = buildLeadIdentity({ seed, levelId, exclude: previous ?? undefined });
  return dependencies.freezeSimulationPersona(actor, turn.turnId, buildSimulationPersonaContext({ seed, levelId, phase, lead }));
}
function terminalOutcome(evaluation: SimulationEvaluation) {
  if (evaluation.gameOver) return "lost";
  return evaluation.levelCompleted || evaluation.telemetryVerbs.includes("won-simulation") ? "won" : "active";
}
function assessTurn(input: SimulationInput, turn: ReservedSimulationTurn) {
  return evaluateLevelEvidence({ levelId: input.levelId, scenario: input.scenario!,
    previousEvidence: turn.context.pedagogyState.evidence, sourceTurnId: turn.turnId, message: input.message, crm: input.crmState,
    intents: input.intents, decision: levelOneDecision(input.turnKind), disclosedFactIds: input.disclosedFactIds });
}
function nextPedagogyState(input: SimulationInput, turn: ReservedSimulationTurn, evaluation: SimulationEvaluation, known?: LevelAssessment, diagnosis?: DiagnosisProgress) {
  const previous = turn.context.pedagogyState;
  if (evaluation.promptInjectionDetected) return { ...previous, scenario: input.scenario, ruleVersion: PEDAGOGY_RULE_VERSION };
  // Level two keeps its evidence as it was: its progress lives in `diagnosis`.
  if (diagnosis) return { ...previous, scenario: input.scenario, ruleVersion: PEDAGOGY_RULE_VERSION, diagnosis };
  const assessment = known ?? assessTurn(input, turn);
  return { ...previous, scenario: input.scenario, ruleVersion: PEDAGOGY_RULE_VERSION,
    evidence: assessment.evidence, revealedFactIds: assessment.revealedFactIds, claims: assessment.claims };
}
// Level two has no evidence rules: the AI judges the turn and the progress comes back with it.
async function respondToTurn(args: { prepared: Extract<Prepared, { kind: "ready" }>; input: SimulationInput; personaContext: SimulationPersonaContext;
  deterministic: SimulationEvaluation; admission: TurnInputs["admission"]; dependencies: SimulationTurnDependencies;
  abortSignal?: AbortSignal; onPartial?: (partial: { leadReplyText?: string }) => void | Promise<void> }
): Promise<{ evaluation: SimulationEvaluation; levelTwo?: LevelTwoStep }> {
  const { prepared, input, personaContext, deterministic, admission, dependencies, abortSignal, onPartial } = args;
  const { actor, reservation: turn } = prepared;
  if (input.levelId !== 2 || deterministic.promptInjectionDetected) {
    const evaluation = await dependencies.simulateLeadResponse(input, { actor, personaContext, abortSignal, onPartial,
      deterministicEvaluation: deterministic, ...admission, admitFallback: admitFallbackFor(prepared, dependencies) });
    return { evaluation };
  }
  const response = await dependencies.simulateLevelTwoTurn({ turnId: turn.turnId, sessionId: input.sessionId, kind: input.turnKind ?? "message",
    message: input.message, phase: turn.attempt.phase, journey: turn.journey, scenario: input.scenario!, history: input.confirmedHistory ?? [],
    progress: input.diagnosis ?? EMPTY_DIAGNOSIS_PROGRESS, personaContext, leadName: input.scenario!.identity.contact.name },
  { actor, abortSignal, onPartial, preadmitted: admission.preadmitted, admitFallback: admitFallbackFor(prepared, dependencies),
    admitIdeas: admitSecondCallFor(prepared, dependencies) });
  return { evaluation: response.evaluation, levelTwo: { progress: response.diagnosis, completedStages: response.completedStages } };
}
type LevelTwoStep = { progress: DiagnosisProgress; completedStages: DiagnosisStage[] };
function buildTurnTelemetry(prepared: Extract<Prepared, { kind: "ready" }>, evaluation: SimulationEvaluation, verb: string, personaDisc: DiSCProfile, step?: LevelTwoStep) {
  const outcome = terminalOutcome(evaluation);
  return createXapiStatement({ tenantId: prepared.actor.tenant.id, userId: prepared.actor.user.id,
    sessionId: prepared.input.sessionId, actorName: prepared.actor.user.fullName,
    verbId: verb, verbDisplay: verb, objectId: `turn-${prepared.reservation.turnId}`,
    objectName: "Simulation turn", levelId: prepared.reservation.attempt.levelId, phase: prepared.reservation.attempt.phase,
    success: (evaluation.evidenceIds ?? []).some((id) => id.startsWith(`${prepared.reservation.turnId}:`)) && !(evaluation.failureCodes ?? []).some((code) => code.startsWith("violated:")),
    extensions: { sessionId: prepared.input.sessionId, turnId: prepared.reservation.turnId,
      levelId: prepared.reservation.attempt.levelId, technique: evaluation.techniqueIdentified,
      applicableCriteria: PEDAGOGY_RUBRICS[prepared.reservation.attempt.levelId].criteria.map((id) => `n${prepared.reservation.attempt.levelId}.${id}`),
      sourceTurnId: prepared.reservation.turnId, ruleVersion: evaluation.ruleVersion,
      failureCodes: evaluation.failureCodes, evidenceIds: evaluation.evidenceIds,
      terminalOutcome: outcome, aiFallbackReason: evaluation.aiFallbackReason, aiFailureModels: evaluation.aiFailureModels,
      ttfbMs: evaluation.ttfbMs ?? null, crmVersion: prepared.reservation.crmVersion,
      // Level two: the conversation's moment and questions, so the study can read when each stage was complete and when the diagnosis opened.
      ...(step ? { diagnosis: { moment: step.progress.moment, questions: step.progress.questions, completedStages: step.completedStages,
        submissions: step.progress.submissions.length, notice: outcome === "active" && step.progress.notice !== null } } : {}),
      messageCount: prepared.reservation.ordinal, activeElapsedMs: prepared.reservation.attempt.activeElapsedMs,
      // telemetry_xapi is readable by tenant members, so the lead's DiSC is stamped only once the attempt has ended.
      ...(outcome === "active" ? {} : { personaDisc }) } });
}

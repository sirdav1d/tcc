import "server-only";
import { generateText, Output } from "ai";
import type { ZodType } from "zod";
import { STRONGEST_JUDGE_MODEL } from "@/constants/ai";
import { LEVEL_THREE_MATERIAL_AI_ACTIVITY, LEVEL_THREE_MATERIAL_MAX_OUTPUT_TOKENS, LEVEL_THREE_MATERIAL_PROVIDER_TIMEOUT_MS } from "@/constants/level-three-material";
import { LEVEL_TWO_MATERIAL_AI_ACTIVITY, LEVEL_TWO_MATERIAL_MAX_OUTPUT_TOKENS, LEVEL_TWO_MATERIAL_PROVIDER_TIMEOUT_MS } from "@/constants/level-two-material";
import { buildLevelThreeMaterialInstructions } from "@/helpers/ai/level-three-material-prompt";
import { buildLevelTwoMaterialCheckPrompt, buildLevelTwoMaterialInstructions, copiesExample } from "@/helpers/ai/level-two-material-prompt";
import { buildNegotiationCaseCheckPrompt } from "@/helpers/ai/negotiation-prompts";
import { registeredConditionsHold, solvingCondition, warmupConditions } from "@/helpers/game/level-two-material";
import { runGuardedAiAttempt } from "@/lib/ai/guarded-attempt";
import { getAiMaxOutputTokens, getJudgeAiModels, getLiveAiModels } from "@/lib/ai/model";
import { caseCheckSchema } from "@/lib/ai/negotiation";
import { AiUsageError } from "@/lib/ai/usage-error";
import { levelThreeMaterialContextSchema, levelThreeMaterialSchema, levelTwoMaterialCheckSchema, levelTwoMaterialContextSchema, levelTwoMaterialSchema } from "@/lib/validation/level-two-material";
import type { CurrentActor } from "@/types/auth";
import type { TenantConfig } from "@/types/domain";
import type { AiActivity } from "@/types/ai-usage";
import type { LevelThreeMaterialContent, LevelTwoMaterialContent } from "@/types/level-two-material";

export type MaterialGeneration<T> = { ok: true; content: T } | { ok: false };

// What differs between the levels: the stored shape, the instructions and the provider limits.
type MaterialSpec<T> = {
  activity: AiActivity;
  maxOutputTokens: number;
  timeoutMs: number;
  schema: ZodType<T>;
  // The commercial context the AI receives, read from the company's config.
  contextSchema: ZodType;
  instructions: () => string;
  temperature: number;
  // Another reading of what was written. A material it does not approve is written again.
  isFair?: (content: T, config: TenantConfig, actor?: CurrentActor) => Promise<boolean>;
};

const LEVEL_TWO_SPEC: MaterialSpec<LevelTwoMaterialContent> = {
  activity: LEVEL_TWO_MATERIAL_AI_ACTIVITY,
  maxOutputTokens: LEVEL_TWO_MATERIAL_MAX_OUTPUT_TOKENS,
  timeoutMs: LEVEL_TWO_MATERIAL_PROVIDER_TIMEOUT_MS,
  schema: levelTwoMaterialSchema,
  contextSchema: levelTwoMaterialContextSchema,
  instructions: buildLevelTwoMaterialInstructions,
  temperature: 0.4,
  isFair: isOneConversation,
};

const LEVEL_THREE_SPEC: MaterialSpec<LevelThreeMaterialContent> = {
  activity: LEVEL_THREE_MATERIAL_AI_ACTIVITY,
  maxOutputTokens: LEVEL_THREE_MATERIAL_MAX_OUTPUT_TOKENS,
  timeoutMs: LEVEL_THREE_MATERIAL_PROVIDER_TIMEOUT_MS,
  schema: levelThreeMaterialSchema,
  contextSchema: levelThreeMaterialContextSchema,
  instructions: buildLevelThreeMaterialInstructions,
  // At zero the lines came out as a manual would write them; at 0.7 some words came out misspelled.
  temperature: 0.4,
  isFair: hasOneAnswer,
};

export function generateLevelTwoMaterial(config: TenantConfig, actor?: CurrentActor): Promise<MaterialGeneration<LevelTwoMaterialContent>> {
  return generateMaterial(LEVEL_TWO_SPEC, config, actor);
}

export function generateLevelThreeMaterial(config: TenantConfig, actor?: CurrentActor): Promise<MaterialGeneration<LevelThreeMaterialContent>> {
  return generateMaterial(LEVEL_THREE_SPEC, config, actor);
}

type Candidate = ReturnType<typeof getLiveAiModels>[number];
type Request<T> = Pick<MaterialSpec<T>, "activity" | "maxOutputTokens" | "timeoutMs" | "schema" | "temperature"> & { system: string; prompt: string };

async function ask<T>(candidate: Candidate, request: Request<T>, actor?: CurrentActor): Promise<T> {
  const attempt = await runGuardedAiAttempt({ actor, model: candidate.name, activity: request.activity }, async (signal) => {
    const result = await generateText({
      model: candidate.model,
      output: Output.object({ schema: request.schema }),
      system: request.system,
      prompt: request.prompt,
      maxOutputTokens: request.maxOutputTokens,
      temperature: request.temperature,
      maxRetries: 0,
      abortSignal: AbortSignal.any([signal, AbortSignal.timeout(request.timeoutMs)]),
    });
    return { value: result.output, usage: result.usage };
  });
  return request.schema.parse(attempt.value);
}

// The right answer once asked about "esses travamentos" to a lead that had only asked for a computer.
async function isOneConversation(content: LevelTwoMaterialContent, { market }: TenantConfig, actor?: CurrentActor): Promise<boolean> {
  if (copiesExample(content, market)) return false;
  const request = { activity: LEVEL_TWO_SPEC.activity, timeoutMs: LEVEL_TWO_SPEC.timeoutMs, maxOutputTokens: getAiMaxOutputTokens(), temperature: 0, schema: levelTwoMaterialCheckSchema, ...buildLevelTwoMaterialCheckPrompt(content, market) };
  const verdict = await firstAnswer(getJudgeAiModels(), (judge) => ask(judge, request, actor));
  return verdict !== null && verdict.answers && verdict.sensible && verdict.solves && verdict.invents;
}

// The lead once complained of two things and only one answer was accepted: each condition is read again, and only the right one may help.
async function hasOneAnswer({ objection, situations: { answer } }: LevelThreeMaterialContent, config: TenantConfig, actor?: CurrentActor): Promise<boolean> {
  if (!registeredConditionsHold(config.offerConditions, answer.conditions)) return false;
  const conditions = answer.conditions.map((text, index) => ({ id: `c${index + 1}`, text }));
  const right = conditions[solvingCondition(answer)].id;
  const request = { activity: LEVEL_THREE_SPEC.activity, timeoutMs: LEVEL_THREE_SPEC.timeoutMs, maxOutputTokens: getAiMaxOutputTokens(), temperature: 0, schema: caseCheckSchema,
    ...buildNegotiationCaseCheckPrompt({ objection, reason: answer.leadQuote, conditions }) };
  const verdict = await firstAnswer(getJudgeAiModels(), (judge) => ask(judge, request, actor));
  return verdict !== null && verdict.conditions.length === conditions.length && verdict.conditions.every(({ id, solves }) => (solves !== "no") === (id === right));
}

// Provider errors can contain prompts or credentials. Only the usage limit reaches the caller.
async function firstAnswer<T>(candidates: Candidate[], attempt: (candidate: Candidate) => Promise<T | null>): Promise<T | null> {
  for (const candidate of candidates) {
    try {
      const answer = await attempt(candidate);
      if (answer !== null) return answer;
    } catch (error) {
      if (error instanceof AiUsageError) throw error;
    }
  }
  return null;
}

// The text is stored, so a weak one written while the main model refuses would stay. Only that model writes it, in any provider, and the
// first one gets a second try, because a checked text is refused more often. A setup without it uses the whole line.
function bestWriters(): Candidate[] {
  const models = getLiveAiModels();
  const best = models.filter(({ name }) => name.includes(STRONGEST_JUDGE_MODEL));
  const writers = best.length > 0 ? best : models;
  return [...writers.slice(0, 1), ...writers];
}

async function generateMaterial<T>(spec: MaterialSpec<T>, company: TenantConfig, actor?: CurrentActor): Promise<MaterialGeneration<T>> {
  const config = { ...company, offerConditions: warmupConditions(company.offerConditions) };
  const context = spec.contextSchema.safeParse(config);
  if (!context.success) return { ok: false };
  if (process.env.AI_LIVE_MODE !== "true") return { ok: false };
  const request = { ...spec, system: spec.instructions(), prompt: JSON.stringify(context.data) };
  const content = await firstAnswer(spec.isFair ? bestWriters() : getLiveAiModels(), async (candidate) => {
    const written = await ask(candidate, request, actor);
    return !spec.isFair || await spec.isFair(written, config, actor) ? written : null;
  });
  return content === null ? { ok: false } : { ok: true, content };
}

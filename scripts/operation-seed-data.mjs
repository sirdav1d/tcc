import { createHash } from "node:crypto";
import { PEDAGOGY_RUBRICS, PEDAGOGY_RULE_VERSION } from "../src/constants/pedagogy.ts";
import { SELLERS_MEMBER_LIMIT } from "../src/constants/sellers.ts";

export const OPERATION_SEED_ID = "cernify-operation-v1";
const DAY_MS = 86_400_000;
const HISTORY_DAYS = 84;
const MIN_TURN_COUNT = 5;
const TURN_COUNT_VARIANTS = 5; // 5 to 9 committed turns per attempt.
const MIN_TURN_PACE_MS = 36_000;
const TURN_PACE_VARIANTS = 11; // 36 to 46 s of active time per turn: 180000 to 414000 ms per attempt.
const BOSS_TIME_LIMIT_MS = 480_000; // Copy of private.boss_time_limit_ms(); the seed cannot call the SQL function.
const TIME_EXPIRY_OFFSET_VARIANTS = 9; // The clock stops a few seconds after the limit: 480000 to 488000 ms.
// One synthetic lead per DiSC profile, using the product's role, first name and surname lists.
// None of the roles can approve, so any level may draw them, and none repeats a seeded seller name.
const SEED_LEADS = [
  { name: "Rodrigo Teixeira", role: "Head de vendas", disc: "D", mood: "apressado" },
  { name: "Juliana Monteiro", role: "Gerente comercial", disc: "I", mood: "curioso" },
  { name: "Henrique Nogueira", role: "Coordenador de treinamento", disc: "S", mood: "evasivo" },
  { name: "Carolina Vieira", role: "Head de pessoas", disc: "C", mood: "analitico" },
];
/** @typedef {ReturnType<typeof operationSeedSellers>[number]} SeedSeller */
const CATALOG = [
  { slug: "ana-martins", name: "Ana Martins", avatar: "ana-martins", level: 5, attempts: 72, winRate: 78 },
  { slug: "lucas-oliveira", name: "Lucas Oliveira", avatar: "lucas-oliveira", level: 3, attempts: 48, winRate: 63 },
  { slug: "camila-santos", name: "Camila Santos", avatar: "camila-santos", level: 2, attempts: 36, winRate: 50 },
  { slug: "rafael-costa", name: "Rafael Costa", avatar: "rafael-costa", level: 1, attempts: 24, winRate: 38 },
  { slug: "diego-almeida", name: "Diego Almeida", avatar: "diego-almeida", level: 0, attempts: 0, winRate: 0 },
];
const DIALOGUE = {
  1: ["Vocês atendem empresas ou consumidores finais?", "Atendemos empresas e temos uma equipe comercial de doze pessoas.", "Como a equipe comercial está organizada?", "Temos oito SDRs e quatro executivos de vendas."],
  2: ["O que tem dificultado a prospecção da equipe?", "Nossos novos SDRs levam muito tempo para ganhar autonomia.", "Qual é o impacto disso nos resultados?", "Perdemos cerca de vinte reuniões por mês durante a rampagem."],
  3: ["Entendo sua preocupação. O que pesa mais na adoção?", "Nossa preocupação é o tempo necessário para a equipe começar a usar.", "Podemos começar com uma equipe piloto acompanhada?", "Um piloto com suporte ajudaria a reduzir essa preocupação."],
  4: ["Como vocês definem orçamento e aprovação para esse projeto?", "A diretoria aprova o investimento após avaliar o retorno esperado.", "Qual é o prazo e quais riscos precisamos considerar?", "Queremos iniciar no próximo trimestre, após a revisão jurídica."],
  5: ["Podemos confirmar o impacto esperado e o próximo passo?", "Queremos reduzir a rampagem e apresentar a proposta à diretoria.", "Qual é a melhor janela para uma reunião com o decisor?", "Podemos conversar na próxima terça-feira, às quatorze horas."],
};

/** @param {string} tenantId @param {string} key */
function seedUuid(tenantId, key) {
  const bytes = createHash("sha256").update(`${OPERATION_SEED_ID}:${tenantId}:${key}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** @param {string} tenantId */
export function operationSeedSellers(tenantId) {
  assertTenant(tenantId);
  return CATALOG.map((seller) => ({ ...seller, id: seedUuid(tenantId, seller.slug), tenant_id: tenantId,
    email: `${seller.slug}.${tenantId}@seed.cernify.example` }));
}

export function planSeedRoster(tenantId, profiles) {
  const candidates = operationSeedSellers(tenantId);
  const seedIds = new Set(candidates.map((seller) => seller.id));
  if (profiles.some((profile) => seedIds.has(profile.id) && profile.removed_at)) throw new Error("Um vendedor do seed foi removido; não será restaurado automaticamente.");
  const active = profiles.filter((profile) => profile.role === "sdr" && !profile.removed_at);
  const existing = new Set(active.map((profile) => profile.id));
  const seats = SELLERS_MEMBER_LIMIT - active.length;
  if (seats < 0) throw new Error("A equipe já ultrapassa o limite de vendedores.");
  const additions = new Set(candidates.filter((seller) => !existing.has(seller.id)).slice(0, seats).map((seller) => seller.id));
  const roster = candidates.filter((seller) => existing.has(seller.id) || additions.has(seller.id));
  if (!roster.length) throw new Error("Não há vagas disponíveis para os vendedores do seed.");
  return roster;
}

/** @param {string} tenantId @param {SeedSeller[]} sellers @param {string} endDate */
export function buildOperationSeed(tenantId, sellers, endDate) {
  assertTenant(tenantId);
  const anchor = Date.parse(`${endDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !Number.isFinite(anchor) || new Date(anchor).toISOString().slice(0, 10) !== endDate) throw new Error("Data inválida; use YYYY-MM-DD.");
  if (sellers.some((seller) => seller.tenant_id !== tenantId)) throw new Error("O seed não pode misturar tenants.");
  const sessions = sellers.flatMap((seller) => sellerSessions(tenantId, seller, anchor));
  const turns = sessions.flatMap((session) => sessionTurns(session));
  const bySession = new Map(sessions.map((session) => [session.id, session]));
  const telemetry = [...turns.map((turn) => turnTelemetry(turn, bySession.get(turn.session_id))),
    ...sessions.filter((session) => session.termination_reason === "time_expired").map((session) => timeExpiredTelemetry(session))];
  return { journeys: sellers.map((seller) => seedJourney(tenantId, seller)), sessions, turns, telemetry };
}

function assertTenant(tenantId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) throw new Error("Informe um tenant UUID válido.");
}

/** @param {string} tenantId @param {SeedSeller} seller */
function seedJourney(tenantId, seller) {
  return { id: seedUuid(tenantId, `journey:${seller.id}`), tenant_id: tenantId, user_id: seller.id,
    current_level: seller.level, phase: "briefing", recovery_wins_needed: 0, consecutive_simulation_wins: 0,
    completed_levels: Array.from({ length: seller.level }, (_, level) => level),
    boss_fights_unlocked: Object.fromEntries(Array.from({ length: 6 }, (_, level) => [level, level > 0 && level <= seller.level])) };
}

/** @param {string} tenantId @param {SeedSeller} seller @param {number} anchor */
function sellerSessions(tenantId, seller, anchor) {
  const wonLevels = new Set();
  return Array.from({ length: seller.attempts }, (_, index) => {
    const level = Math.floor(index * seller.level / seller.attempts) + 1;
    const lastInLevel = index === seller.attempts - 1 || Math.floor((index + 1) * seller.level / seller.attempts) + 1 > level;
    const boss = wonLevels.has(level) && (lastInLevel || index % 6 === 5);
    const won = !wonLevels.has(level) || lastInLevel || (index * 37 + seller.attempts) % 100 < seller.winRate - 12 + Math.floor(index * 24 / seller.attempts);
    if (won && !boss) wonLevels.add(level);
    const daysAgo = Math.floor((seller.attempts - index - 1) * (HISTORY_DAYS - 1) / (seller.attempts - 1));
    const completed = anchor - daysAgo * DAY_MS + (13 + index % 7) * 3_600_000 + (index * 7 % 60) * 60_000;
    const turnCount = MIN_TURN_COUNT + index % TURN_COUNT_VARIANTS;
    const { status, terminationReason } = attemptOutcome(boss, won);
    const activeElapsedMs = attemptActiveMs(index, turnCount, terminationReason);
    const id = seedUuid(tenantId, `${seller.id}:session:${index}`);
    return { id, tenant_id: tenantId, user_id: seller.id,
      level_id: level, phase: boss ? "boss" : "simulation", status, termination_reason: terminationReason,
      schema_version: 2, state_version: turnCount, crm_version: 1,
      // Consecutive attempts of a seller on a level are consecutive indexes, so the lead never repeats first name nor DiSC.
      attempt_seed: OPERATION_SEED_ID, persona_context: { synthetic: true, seedId: OPERATION_SEED_ID, attemptSeed: id,
        persona: SEED_LEADS[index % SEED_LEADS.length], behaviorDirectives: [] },
      crm_state: seedCrm(index, won), started_at: new Date(completed - activeElapsedMs).toISOString(), completed_at: new Date(completed).toISOString(),
      active_elapsed_ms: activeElapsedMs, clock_started_at: null, clock_paused: true };
  });
}

/** A simulation can no longer be lost, so an unfinished one is abandoned; a final challenge not won ends by time expiry. */
function attemptOutcome(boss, won) {
  if (won) return { status: "completed", terminationReason: null };
  return boss ? { status: "game_over", terminationReason: "time_expired" } : { status: "abandoned", terminationReason: null };
}

function attemptActiveMs(index, turnCount, terminationReason) {
  if (terminationReason === "time_expired") return BOSS_TIME_LIMIT_MS + index % TIME_EXPIRY_OFFSET_VARIANTS * 1_000;
  return turnCount * (MIN_TURN_PACE_MS + index % TURN_PACE_VARIANTS * 1_000);
}

function seedCrm(index, won) {
  return { company: ["Atlas Logística (demo)", "Horizonte Software (demo)", "Vértice Consultoria (demo)"][index % 3],
    contactName: ["Marina Souza", "Pedro Lima", "Carolina Alves"][index % 3], authority: won ? "Diretoria comercial" : "A confirmar",
    pain: "Rampagem lenta da equipe de vendas", budget: won ? "R$ 4.800 mensais em avaliação" : "A confirmar",
    timing: "Próximo trimestre", nextStep: won ? "Reunião de diagnóstico com a diretoria" : "Retomar a investigação",
    scheduledAt: "", notes: `Dados fictícios de demonstração — ${OPERATION_SEED_ID}.` };
}

/** @param {ReturnType<typeof sellerSessions>[number]} session */
function sessionTurns(session) {
  const rubric = PEDAGOGY_RUBRICS[session.level_id];
  const dialogue = DIALOGUE[session.level_id];
  const won = session.status === "completed";
  // Only a won attempt ends on its last turn; the others end (expiry, restart) after it.
  const turnSlots = session.state_version + Number(!won);
  return Array.from({ length: session.state_version }, (_, index) => {
    const id = seedUuid(session.tenant_id, `${session.id}:turn:${index}`);
    const terminal = index === session.state_version - 1;
    const unmet = terminal && !won;
    const exchange = index % 2 * 2; // The two scripted exchanges of the level alternate until the final turn.
    const failureCodes = unmet ? [`missing:n${session.level_id}.${rubric.criteria[index % rubric.criteria.length]}`] : [];
    const response = terminal ? (unmet ? "Precisamos entender melhor essa necessidade antes de avançar." : "Combinado, vamos avançar com esse próximo passo.") : dialogue[exchange + 1];
    const message = terminal ? "Vou registrar o que alinhamos e confirmar o próximo passo." : dialogue[exchange];
    const evaluation = { synthetic: true, seedId: OPERATION_SEED_ID, ruleVersion: PEDAGOGY_RULE_VERSION, failureCodes,
      evidenceIds: [], leadReplyText: response,
      techniqueIdentified: rubric.technique, feedback: unmet ? "Investigue os critérios pendentes antes de propor o próximo passo." : "Boa investigação e alinhamento do próximo passo.",
      gameOver: false, levelCompleted: terminal && won, bossUnlocked: false, recoveryWinsNeeded: 0,
      telemetryVerbs: turnVerbs(terminal, won), promptInjectionDetected: false };
    const at = new Date(Date.parse(session.started_at) + session.active_elapsed_ms * (index + 1) / turnSlots).toISOString();
    return { id, tenant_id: session.tenant_id, user_id: session.user_id, session_id: session.id,
      request_id: seedUuid(session.tenant_id, `${id}:request`), ordinal: index + 1, status: "committed",
      payload_hash: createHash("sha256").update(`${OPERATION_SEED_ID}:${message}:${id}`).digest("hex"),
      message, response, evaluation, result: { synthetic: true, seedId: OPERATION_SEED_ID, evaluation },
      rule_version: PEDAGOGY_RULE_VERSION, created_at: at, committed_at: at, expected_journey_version: 0,
      expected_state_version: index, crm_version: 1, crm_snapshot: session.crm_state };
  });
}

/** Only a won attempt ends on a telemetry verb; the others end later, by expiry or restart. */
function turnVerbs(terminal, won) {
  if (!terminal) return ["continued-simulation"];
  return won ? ["won-simulation"] : [];
}

/** Statement the SQL passive clock writes when the final challenge limit is reached. @param {ReturnType<typeof sellerSessions>[number]} session */
function timeExpiredTelemetry(session) {
  const context = { tenantId: session.tenant_id, userId: session.user_id, sessionId: session.id, levelId: session.level_id,
    phase: "boss", schemaVersion: "xapi-sg-1.0" };
  return { id: seedUuid(session.tenant_id, `${session.id}:time-expired`), tenant_id: session.tenant_id, user_id: session.user_id,
    session_id: session.id, created_at: session.completed_at, xapi_statement: {
      actor: { id: session.user_id, name: "Vendedor de demonstração" }, verb: { id: "time-expired", display: "Tempo esgotado" },
      object: { id: `simulation-session-${session.id}`, definition: { name: `Boss fight do nível ${session.level_id}` } },
      result: { success: false, score: { scaled: 0 }, extensions: { synthetic: true, seedId: OPERATION_SEED_ID,
        activeElapsedMs: session.active_elapsed_ms, levelId: session.level_id } },
      context: { extensions: context }, timestamp: session.completed_at } };
}

/** @param {ReturnType<typeof sessionTurns>[number]} turn @param {ReturnType<typeof sellerSessions>[number]} session */
function turnTelemetry(turn, session) {
  const evaluation = turn.evaluation;
  const applicableCriteria = PEDAGOGY_RUBRICS[session.level_id].criteria.map((criterion) => `n${session.level_id}.${criterion}`);
  return { id: seedUuid(turn.tenant_id, `${turn.id}:telemetry`), tenant_id: turn.tenant_id, user_id: turn.user_id,
    session_id: turn.session_id, created_at: turn.committed_at, xapi_statement: {
      actor: { id: turn.user_id, name: "Vendedor de demonstração" }, verb: { id: "evaluated-turn", display: "Turno avaliado" },
      object: { id: `turn-${turn.id}`, definition: { name: "Turno de demonstração" } },
      result: { success: !evaluation.gameOver, extensions: { synthetic: true, seedId: OPERATION_SEED_ID,
        sessionId: session.id, turnId: turn.id, sourceTurnId: turn.id, levelId: session.level_id,
        ruleVersion: PEDAGOGY_RULE_VERSION, technique: evaluation.techniqueIdentified,
        applicableCriteria, failureCodes: evaluation.failureCodes, evidenceIds: [],
        terminalOutcome: evaluation.gameOver ? "lost" : evaluation.levelCompleted ? "won" : "active", crmVersion: 1 } },
      context: { extensions: { tenantId: turn.tenant_id, userId: turn.user_id, sessionId: session.id,
        levelId: session.level_id, phase: session.phase, schemaVersion: "xapi-sg-1.0" } }, timestamp: turn.committed_at,
    } };
}

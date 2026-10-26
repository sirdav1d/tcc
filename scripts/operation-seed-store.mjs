import { buildOperationSeed, OPERATION_SEED_ID, operationSeedSellers, planSeedRoster } from "./operation-seed-data.mjs";

const BATCH_SIZE = 100;

export async function prepareOperationSeed(client, tenantId, requestedDate) {
  operationSeedSellers(tenantId); // Validate before sending the target to the API.
  const [tenant, profiles] = await Promise.all([
    readResult(client.from("tenants").select("id, name").eq("id", tenantId).maybeSingle()),
    readProfiles(client, tenantId),
  ]);
  if (!tenant || !profiles.some((profile) => profile.role === "admin" && !profile.removed_at)) throw new Error("O tenant precisa existir e ter um gestor ativo.");
  const sellers = planSeedRoster(tenantId, profiles);
  const accounts = await Promise.all(sellers.map((seller) => readSeedAccount(client, seller)));
  sellers.forEach((seller, index) => assertExistingProfile(seller, accounts[index], profiles));
  const endDate = resolveSeedDate(requestedDate, accounts.filter(Boolean).map((account) => account.app_metadata.cernify_seed_date));
  const data = buildOperationSeed(tenantId, sellers, endDate);
  const missing = await readMissingRows(client, data);
  return { tenant, tenantId, endDate, sellers, data, missing, newSellers: sellers.filter((_, index) => !accounts[index]) };
}

export function resolveSeedDate(requested, existingDates, now = new Date()) {
  const dates = new Set(existingDates);
  if (dates.size > 1 || dates.has(undefined)) throw new Error("As contas do seed têm datas incompatíveis.");
  const existing = existingDates[0];
  if (requested && existing && requested !== existing) throw new Error(`Este seed já usa a data ${existing}; seus dados não serão reescritos.`);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type) => parts.find((item) => item.type === type).value;
  const today = `${part("year")}-${part("month")}-${part("day")}`;
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const date = requested ?? existing ?? yesterday;
  if (date > yesterday) throw new Error("Escolha uma data anterior a hoje para não gerar treinos no futuro.");
  return date;
}

export function assertSeedAccount(account, seller) {
  const metadata = account.app_metadata;
  if (account.id !== seller.id || account.email !== seller.email || metadata?.cernify_seed_id !== OPERATION_SEED_ID
    || metadata.cernify_tenant_id !== seller.tenant_id || metadata.cernify_role !== "sdr") throw new Error("Conta existente não pertence a este seed e tenant; nenhuma conta será adotada.");
}

async function readSeedAccount(client, seller) {
  const { data, error } = await client.auth.admin.getUserById(seller.id);
  if (error?.status === 404 || error?.code === "user_not_found") return null;
  if (error) throw new Error(`Não foi possível consultar a conta do seed: ${error.message}`);
  if (!data.user) throw new Error("Auth retornou uma conta inválida.");
  assertSeedAccount(data.user, seller);
  return data.user;
}

function assertExistingProfile(seller, account, profiles) {
  const profile = profiles.find((item) => item.id === seller.id);
  if (!account && !profile) return;
  if (!account || !profile || profile.tenant_id !== seller.tenant_id || profile.role !== "sdr"
    || profile.email !== seller.email || profile.removed_at) throw new Error("Auth e perfil do vendedor estão inconsistentes; o seed foi interrompido.");
}

async function readProfiles(client, tenantId) {
  const profiles = [];
  for (let offset = 0; ; offset += BATCH_SIZE) {
    const page = await readResult(client.from("users").select("id, tenant_id, email, role, removed_at").eq("tenant_id", tenantId).order("id").range(offset, offset + BATCH_SIZE - 1));
    profiles.push(...page);
    if (page.length < BATCH_SIZE) return profiles;
  }
}

async function readMissingRows(client, data) {
  const [journeys, sessions, turns, telemetry] = await Promise.all([
    missingJourneys(client, data.journeys),
    missingRecords(client, "simulation_sessions", data.sessions, "attempt_seed", (row) => row.attempt_seed === OPERATION_SEED_ID),
    missingRecords(client, "simulation_turns", data.turns, "session_id, evaluation", (row) => row.evaluation?.seedId === OPERATION_SEED_ID),
    missingRecords(client, "telemetry_xapi", data.telemetry, "session_id, xapi_statement", (row) => row.xapi_statement?.result?.extensions?.seedId === OPERATION_SEED_ID),
  ]);
  return { journeys, sessions, turns, telemetry };
}

async function missingJourneys(client, rows) {
  const existing = await readResult(client.from("user_journey").select("tenant_id, user_id").in("user_id", rows.map((row) => row.user_id)));
  for (const row of existing) if (!rows.some((expected) => expected.user_id === row.user_id && expected.tenant_id === row.tenant_id)) throw new Error("A jornada pertence a outro tenant.");
  return rows.filter((row) => !existing.some((item) => item.user_id === row.user_id));
}

async function missingRecords(client, table, rows, extraColumns, hasMarker) {
  const existing = [];
  for (let offset = 0; offset < rows.length; offset += BATCH_SIZE) {
    const batch = rows.slice(offset, offset + BATCH_SIZE);
    const found = await readResult(client.from(table).select(`id, tenant_id, user_id, ${extraColumns}`).in("id", batch.map((row) => row.id)));
    const expected = new Map(batch.map((row) => [row.id, row]));
    for (const row of found) {
      const match = expected.get(row.id);
      if (!match || row.tenant_id !== match.tenant_id || row.user_id !== match.user_id || !hasMarker(row)
        || (match.session_id && row.session_id !== match.session_id)) throw new Error(`Colisão com dados que não pertencem ao seed em ${table}.`);
    }
    existing.push(...found);
  }
  const ids = new Set(existing.map((row) => row.id));
  return rows.filter((row) => !ids.has(row.id));
}

export async function applyOperationSeed(client, plan) {
  for (const seller of plan.newSellers) await createSeedSeller(client, seller, plan.endDate);
  await insertRows(client, "user_journey", plan.missing.journeys, "tenant_id,user_id");
  // The database requires an existing successful simulation before inserting a boss attempt.
  await insertRows(client, "simulation_sessions", plan.missing.sessions.filter((row) => row.phase === "simulation"));
  await insertRows(client, "simulation_sessions", plan.missing.sessions.filter((row) => row.phase === "boss"));
  await insertRows(client, "simulation_turns", plan.missing.turns);
  await insertRows(client, "telemetry_xapi", plan.missing.telemetry);
}

export function existingSeedSellers(plan) {
  const pending = new Set(plan.newSellers.map((seller) => seller.id));
  return plan.sellers.filter((seller) => !pending.has(seller.id));
}

/** Deletes the seed accounts validated by prepare; the database cascades their journeys, attempts, turns and telemetry. */
export async function resetOperationSeed(client, plan) {
  const existing = existingSeedSellers(plan);
  for (const seller of existing) {
    const { error } = await client.auth.admin.deleteUser(seller.id);
    if (error) throw new Error(`Não foi possível remover ${seller.name}: ${error.message}`);
  }
  return existing;
}

async function createSeedSeller(client, seller, endDate) {
  const { data, error } = await client.auth.admin.createUser({ id: seller.id, email: seller.email, email_confirm: false,
    user_metadata: { full_name: seller.name, avatar_id: seller.avatar },
    app_metadata: { cernify_tenant_id: seller.tenant_id, cernify_role: "sdr", cernify_invitation_pending: true,
      cernify_seed_id: OPERATION_SEED_ID, cernify_seed_date: endDate } });
  if (error || !data.user) throw new Error(`Não foi possível criar ${seller.name}: ${error?.message ?? "conta ausente"}`);
  assertSeedAccount(data.user, seller);
  const profile = await readResult(client.from("users").select("id, tenant_id, email, role, removed_at").eq("id", seller.id).maybeSingle());
  assertExistingProfile(seller, data.user, profile ? [profile] : []);
}

async function insertRows(client, table, rows, onConflict = "id") {
  for (let offset = 0; offset < rows.length; offset += BATCH_SIZE) {
    await readResult(client.from(table).upsert(rows.slice(offset, offset + BATCH_SIZE), { onConflict, ignoreDuplicates: true }).select("id"));
  }
}

async function readResult(query) {
  const { data, error } = await query;
  if (error) throw new Error(`Supabase: ${error.message}`);
  return data;
}

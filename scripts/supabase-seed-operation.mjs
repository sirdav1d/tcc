import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { resolveEnvironment } from "./env-file.mjs";
import { prepareOperationSeed, applyOperationSeed, existingSeedSellers, resetOperationSeed, resolveSeedDate } from "./operation-seed-store.mjs";

async function main() {
  const { values } = parseArgs({ options: { tenant: { type: "string" }, date: { type: "string" }, reset: { type: "boolean", default: false }, apply: { type: "boolean", default: false }, help: { type: "boolean", default: false } } });
  if (values.help) {
    console.log("npm run supabase:seed-operation -- --tenant <uuid> [--date YYYY-MM-DD] [--reset] [--apply]\nSem --apply, apenas consulta e mostra o plano. Reexecuções preservam a data e os registros existentes.\nCom --reset, remove as contas fictícias do seed e todos os dados delas antes de recriá-los.");
    return;
  }
  if (!values.tenant) throw new Error("Informe explicitamente --tenant <uuid>. Use --help para ver as opções.");
  const env = resolveEnvironment();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente do servidor.");
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  // A reset discards the previous anchor date, so a requested date only applies to the recreated data.
  let plan = await prepareOperationSeed(client, values.tenant, values.reset ? undefined : values.date);
  console.log(JSON.stringify({ mode: values.apply ? "apply" : "preview", project: new URL(env.NEXT_PUBLIC_SUPABASE_URL).host,
    tenant: plan.tenant, endDate: values.reset ? resolveSeedDate(values.date, []) : plan.endDate, sellersToReset: values.reset ? existingSeedSellers(plan).map((seller) => seller.name) : [],
    sellersToCreate: plan.newSellers.map((seller) => seller.name),
    rowsToInsert: Object.fromEntries(Object.entries(plan.missing).map(([table, rows]) => [table, rows.length])) }, null, 2));
  if (!values.apply) return;
  if (values.reset) {
    await resetOperationSeed(client, plan);
    plan = await prepareOperationSeed(client, values.tenant, values.date);
  }
  await applyOperationSeed(client, plan);
  const verified = await prepareOperationSeed(client, values.tenant, plan.endDate);
  if (verified.newSellers.length || Object.values(verified.missing).some((rows) => rows.length)) throw new Error("O seed ficou incompleto; execute novamente para retomar os registros pendentes.");
  console.log(`Seed verificado: ${verified.sellers.length} vendedores fictícios, ${verified.data.sessions.length} treinos, ${verified.data.turns.length} avaliações e ${verified.data.telemetry.length} eventos. Nenhum convite enviado.`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });

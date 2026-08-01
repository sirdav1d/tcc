import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import WebSocket from "ws";
import { readEnvFile, upsertEnvValues } from "./env-file.mjs";

const envFile = resolve(process.env.ENV_FILE ?? ".env");
const { values } = readEnvFile(envFile);

const supabaseUrl = values.get("NEXT_PUBLIC_SUPABASE_URL")?.trim();
const serviceRoleKey = values.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();

if (!supabaseUrl || !serviceRoleKey) {
  console.log("Supabase URL ou service role ausente. Seed de admin local ignorado.");
  process.exit(0);
}

const email = values.get("LOCAL_TEST_ADMIN_EMAIL")?.trim() || "admin.local+tcc@example.com";
const password =
  values.get("LOCAL_TEST_ADMIN_PASSWORD")?.trim() ||
  `TccLocal-${randomBytes(18).toString("base64url")}aA1!`;

upsertEnvValues(envFile, {
  LOCAL_TEST_ADMIN_EMAIL: email,
  LOCAL_TEST_ADMIN_PASSWORD: password,
});

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
  realtime: {
    transport: WebSocket,
  },
});

const user = await findOrCreateUser(supabase, { email, password });
await ensureTenantState(supabase, user.id);

console.log(`Admin local pronto: ${email}.`);
console.log("Senha salva em LOCAL_TEST_ADMIN_PASSWORD no .env.");

async function findOrCreateUser(client, input) {
  const existing = await findUserByEmail(client, input.email);

  if (existing) {
    const { data, error } = await client.auth.admin.updateUserById(existing.id, {
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: "Admin Local TCC",
      },
    });

    if (error) throw error;
    return data.user;
  }

  const { data, error } = await client.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      full_name: "Admin Local TCC",
    },
  });

  if (error) throw error;
  return data.user;
}

async function findUserByEmail(client, email) {
  let page = 1;

  while (page < 20) {
    const { data, error } = await client.auth.admin.listUsers({
      page,
      perPage: 100,
    });

    if (error) throw error;

    const user = data.users.find((candidate) => candidate.email === email);
    if (user) return user;

    if (data.users.length < 100) return null;
    page += 1;
  }

  return null;
}

async function ensureTenantState(client, userId) {
  const { data: profile, error: profileError } = await client
    .from("users")
    .select("tenant_id")
    .eq("id", userId)
    .single();

  if (profileError) throw profileError;

  const { error: tenantError } = await client
    .from("tenants")
    .update({
      name: "Tenant Local TCC",
    })
    .eq("id", profile.tenant_id);

  if (tenantError) throw tenantError;
}

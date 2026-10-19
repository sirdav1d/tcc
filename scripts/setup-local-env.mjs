import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { resolveEnvironment, upsertEnvValues } from "./env-file.mjs";

const envFile = resolve(process.env.ENV_FILE ?? (existsSync(".env.local") ? ".env.local" : ".env"));
const values = new Map(Object.entries(resolveEnvironment()));

const updates = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  AI_LIVE_MODE: "false",
  AI_MAX_OUTPUT_TOKENS: "900",
  NVIDIA_MODEL: "nvidia/nemotron-3-ultra-550b-a55b",
  GROQ_MODEL: "openai/gpt-oss-20b",
  OPENROUTER_MODEL: "nvidia/nemotron-3-super-120b-a12b:free",
};

const supabaseAnon = values.get("NEXT_PUBLIC_SUPABASE_ANON_KEY")?.trim();
const supabasePublishable = values.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")?.trim();

if (supabaseAnon && !supabasePublishable) {
  updates.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = supabaseAnon;
}

const changed = upsertEnvValues(envFile, updates);

console.log(`Ambiente local atualizado em ${envFile}.`);
console.log(
  changed.length > 0
    ? `Variaveis preenchidas: ${changed.join(", ")}.`
    : "Nenhuma variavel foi alterada; valores existentes foram preservados."
);

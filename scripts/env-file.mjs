import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

export function readEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return { text: "", values: new Map() };
  }

  const text = readFileSync(filePath, "utf8");
  return { text, values: parseEnvText(text) };
}

function parseEnvText(text) {
  const values = new Map(Object.entries(parseEnv(text)));
  // Our writer uses JSON strings to preserve all special characters exactly.
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(".*")\s*$/);
    if (!match) continue;
    try { values.set(match[1], JSON.parse(match[2])); } catch { /* Native dotenv value. */ }
  }
  return values;
}

/** @param {Record<string, string | undefined>} overrides */
export function resolveEnvironment(overrides = process.env, directory = process.cwd()) {
  const files = [".env", ".env.local"];
  if (overrides.ENV_FILE) {
    const explicit = resolve(directory, overrides.ENV_FILE);
    if (!existsSync(explicit)) throw new Error("ENV_FILE does not exist.");
    files.push(explicit);
  }
  const layers = files.map((file) => Object.fromEntries(readEnvFile(resolve(directory, file)).values));
  layers.push(Object.fromEntries(Object.entries(overrides).filter(([, value]) => value !== undefined)));
  return layers.reduce(mergeEnvironmentLayer, {});
}

function mergeEnvironmentLayer(values, layer) {
  if (Object.hasOwn(layer, "NEXT_PUBLIC_SUPABASE_URL") && layer.NEXT_PUBLIC_SUPABASE_URL !== values.NEXT_PUBLIC_SUPABASE_URL) {
    for (const key of ["SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]) delete values[key];
  }
  return Object.assign(values, layer);
}

export function mergeEnvText(text, updates, { overwrite = false } = {}) {
  const values = parseEnvText(text);
  const lines = text ? text.split(/\r?\n/) : [];
  const seen = new Set();
  const changed = [];

  const nextLines = lines.map((line) => {
    const match = line.match(/^(\s*)([A-Za-z_][A-Za-z0-9_]*=)(.*)$/);
    if (!match) return line;

    const key = match[2].slice(0, -1);
    if (!Object.hasOwn(updates, key)) return line;

    seen.add(key);
    const current = values.get(key) ?? "";
    if (!overwrite && current.trim()) return line;

    changed.push(key);
    return `${match[1]}${match[2]}${formatEnvValue(updates[key])}`;
  });

  for (const [key, value] of Object.entries(updates)) {
    if (seen.has(key)) continue;
    if (!overwrite && (values.get(key) ?? "").trim()) continue;
    if (nextLines.length > 0 && nextLines[nextLines.length - 1] !== "") {
      nextLines.push("");
    }
    nextLines.push(`${key}=${formatEnvValue(value)}`);
    changed.push(key);
  }

  const output = nextLines.join("\n").replace(/\n*$/, "\n");

  return { changed, output };
}

export function upsertEnvValues(filePath, updates, options = {}) {
  const { text } = readEnvFile(filePath);
  const { changed, output } = mergeEnvText(text, updates, options);
  writeFileSync(filePath, output, { mode: 0o600 });

  return changed;
}

function formatEnvValue(value) {
  const stringValue = String(value);
  if (/[\s#"'`$\\]/.test(stringValue)) {
    return JSON.stringify(stringValue);
  }

  return stringValue;
}

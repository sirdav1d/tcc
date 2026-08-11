import { readFileSync, writeFileSync, existsSync } from "node:fs";

export function readEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return { text: "", values: new Map() };
  }

  const text = readFileSync(filePath, "utf8");
  return { text, values: parseEnvText(text) };
}

function parseEnvText(text) {
  const values = new Map();

  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    values.set(match[1], unquoteEnvValue(match[2].trim()));
  }

  return values;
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
  writeFileSync(filePath, output);

  return changed;
}

function unquoteEnvValue(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

function formatEnvValue(value) {
  const stringValue = String(value);
  if (/[\s#"'`$\\]/.test(stringValue)) {
    return JSON.stringify(stringValue);
  }

  return stringValue;
}

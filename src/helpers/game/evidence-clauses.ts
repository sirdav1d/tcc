// A bounded clause parser for the action constructions in the evidence catalog.
// Context belongs to a predicate or its governing frame, not to arbitrary words
// elsewhere in the sentence. Unknown language is not awarded evidence here.
export function hasAssertedPredicate(statement: string, predicate: RegExp) {
  return Array.from(statement.matchAll(predicate)).some((match) => {
    const before = currentFrame(statement.slice(0, match.index));
    const after = statement.slice(match.index + match[0].length);
    const frame = governingFrame(before);
    const prefix = localPrefix(before);
    const suffix = after.split(/\s+e\s+/)[0].trim();
    return !frame && !isScopedPrefix(prefix) && !isScopedSuffix(suffix);
  });
}

function currentFrame(prefix: string) {
  let start = 0;
  for (const conclusion of prefix.matchAll(/\b(?:por isso|portanto|logo|assim)\b/g)) {
    const preceding = prefix.slice(start, conclusion.index).replace(/[,\s]+$/, "");
    // "Disse que portanto..." still starts the attributed complement. Once
    // that proposition has content, a conclusion starts a new governing frame.
    if (/\bque(?:\s+(?:eu|nos))?$/.test(preceding)) continue;
    start = conclusion.index + conclusion[0].length;
  }
  return prefix.slice(start);
}

function governingFrame(prefix: string) {
  // Attribution has scope across commas and coordinated reported actions.
  if (/^(?:segundo|conforme|de acordo com|se|caso)\b/.test(prefix.trim())) return true;
  if (hasEmbeddedNonAssertion(prefix)) return true;
  return /\b(?:dizer|expressao|frase)\s*$/.test(prefix);
}

const REPORTING_VERBS = new Set(["afirmou", "afirma", "comentou", "comenta", "disse", "disseram", "diz", "perguntou", "perguntaram", "pergunta", "relatou", "relata", "declarou", "declara"]);

function hasEmbeddedNonAssertion(prefix: string) {
  // "Que" introduces content, not necessarily reported content. Performative
  // commitments (confirmo/garanto que) keep the speaker responsible for it.
  const complements = Array.from(prefix.matchAll(/\b([a-z]+)\s+que\b/g));
  return complements.some((match) => {
    if (REPORTING_VERBS.has(match[1])) return true;
    const matrixPrefix = localPrefix(prefix.slice(0, match.index));
    return /\b(?:nao|nunca|jamais)$/.test(matrixPrefix);
  });
}

function localPrefix(prefix: string) {
  // Coordination starts another predication. Keep attribution separate so a
  // second coordinated action inside a report cannot become a real action.
  const clauses = prefix.split(/,|\s+e\s+/);
  return clauses.at(-1)!.trim();
}

function isScopedPrefix(prefix: string) {
  if (/^(?:se|caso)\b/.test(prefix)) return true;
  return /\b(?:nao|nunca|jamais|talvez)(?:\s+(?:eu|nos))?$/.test(prefix);
}

function isScopedSuffix(suffix: string) {
  if (/\?|\b(?:foi|era) o que\b/.test(suffix)) return true;
  // Only a condition attached directly to the offer (after its amount/time)
  // qualifies it. A later "verifico se" is a separate predicate.
  return /^(?:de \d+(?:[.,]\d+)?%\s*)?(?:agora\s*)?(?:,\s*)?(?:se|caso|condicionad[oa])\b/.test(suffix);
}

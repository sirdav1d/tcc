export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
export const NVIDIA_API_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
// Tried after the configured model and after Groq: each model has its own quota and its own capacity.
export const NVIDIA_FALLBACK_MODELS = ["qwen/qwen4-35b-a3b"];
export const GROQ_FALLBACK_MODELS = ["openai/gpt-oss-120b"];
// Measured on 2026-12-26 with the same written diagnoses: Nemotron 21 of 22 right, gpt-oss-120b 19 of 25, gpt-oss-20b 7 of 16.
export const STRONGEST_JUDGE_MODEL = "nemotron-3.5-super-vl";
export const WEAKEST_JUDGE_MODEL = "gpt-oss-20b";
// How long a refused model stays at the end of the line when the provider does not say it.
export const AI_MODEL_PAUSE_MS = 60_000;
export const AI_MODEL_RESPONSE_TIMEOUT_MS = 20_000;
// The main model has all the others behind it, so a hung one is given up earlier.
export const AI_MAIN_MODEL_TIMEOUT_MS = 12_000;
// The question ideas hold the seller's next message, so they give up early.
export const AI_IDEAS_TIMEOUT_MS = 5_000;
// At zero the same ideas came back turn after turn; at 0.7 some of them left the subject.
export const AI_IDEAS_TEMPERATURE = 0.6;
export const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
// Measured on 2026-12-26. All free models share the account's daily quota: they cover a model that is down, not more messages.
export const OPENROUTER_FALLBACK_MODELS = ["prime-intellect/intellect-4:free", "particle-ai/particle-1:free"];
// These refuse a request with reasoning turned off.
export const OPENROUTER_REASONING_MODELS = new Set(["prime-intellect/intellect-4:free"]);
// Vercel AI Gateway, measured on 2026-12-26. Both providers may keep the conversations to improve their models.
export const AI_GATEWAY_FREE_MODELS = ["reflection/beam-contributor", "nvidia/nemotron-3.5-lightning-free"];
// These always reason; the other ones run without it.
export const AI_GATEWAY_REASONING_MODELS = new Set(["reflection/beam-contributor"]);
// These ignore the response format of the request, so the schema also goes in the instructions.
export const AI_GATEWAY_SCHEMA_IN_PROMPT_MODELS = new Set(["nvidia/nemotron-3.5-lightning-free"]);
export const DEFAULT_MAX_OUTPUT_TOKENS = 900;
// A lead case carries six clues and the hints; the default would cut its JSON.
export const LEAD_CASE_MAX_OUTPUT_TOKENS = 1_600;
// The longest of 454 level 2 replies had 414 characters. Beyond this the model is repeating itself, so the next one answers.
export const LEAD_REPLY_MAX_CHARACTERS = 600;
export const UNSUPPORTED_GROQ_STRUCTURED_OUTPUT_MODELS = new Set([
  "llama-3.3-70b-versatile",
]);

export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
export const NVIDIA_API_BASE_URL = "https://integrate.api.nvidia.com/v1";
// Always the first one behind the main model, whatever GROQ_MODEL says. Measured on 2026-12-27: 29 of 29 messages read right, in 0.6 s.
export const GROQ_FIRST_RESERVE_MODEL = "qwen/qwen3.8-27b";
// It has 1,000 output tokens a minute and counts what is asked for, not what is written: a turn asks for little, and only a case takes the minute.
export const GROQ_FIRST_RESERVE_OUTPUT_TOKENS = { turn: 500, leadCase: 950 };
// At Groq's default it put foreign words in the middle of the lead's lines.
export const GROQ_FIRST_RESERVE_TEMPERATURE = 0.4;
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
// Tried after the configured model and after Groq: each model has its own quota and its own capacity.
export const NVIDIA_FALLBACK_MODELS = ["qwen/qwen4-35b-a3b"];
export const GROQ_FALLBACK_MODELS = ["openai/gpt-oss-120b"];
// Measured on 2026-12-26 with the same written diagnoses: Nemotron 21 of 22 right, gpt-oss-120b 19 of 25, gpt-oss-20b 7 of 16.
export const STRONGEST_JUDGE_MODEL = "nemotron-3.5-super-vl";
// Measured on 2026-12-27 with the messages of level 3: Qwen 29 of 29, gpt-oss-120b 34 of 37, Beam 35 of 36, Gemma 22 of 25, GLM 19 of 25.
export const GOOD_JUDGE_MODELS = ["qwen3.8-27b", "gpt-oss-120b", "beam-contributor", "gemma-4-26b-a4b-it"];
// Lightning understood a right diagnosis and copied its proofs wrong.
export const WEAK_JUDGE_MODELS = ["gpt-oss-20b", "glm-4.7-flash", "nemotron-3.5-lightning"];
// How long a refused model stays at the end of the line when the provider does not say it.
export const AI_MODEL_PAUSE_MS = 60_000;
export const AI_MODEL_RESPONSE_TIMEOUT_MS = 20_000;
// The main model has all the others behind it, so a hung one is given up earlier.
export const AI_MAIN_MODEL_TIMEOUT_MS = 12_000;
// A sale has written lines and reads the words of a message without an AI, so nobody waits longer than this for one to read or to answer.
export const SALE_REPLY_DEADLINE_MS = 12_000;
// A refused report can end the attempt, so its judge gets more time than a line of the conversation.
export const REPORT_JUDGE_DEADLINE_MS = 25_000;
// The question ideas hold the seller's next message, so they give up early.
export const AI_IDEAS_TIMEOUT_MS = 5_000;
// At zero the same ideas came back turn after turn; at 0.7 some of them left the subject.
export const AI_IDEAS_TEMPERATURE = 0.6;
// Without one, the lead of the negotiation mixed English and words that do not exist into the livelier profiles.
export const NEGOTIATION_LEAD_TEMPERATURE = 0.4;
// The second reading of a mistake holds the lead's reply. Past this, the mistake is dropped: only a proven one is punished.
export const AI_MISTAKE_CHECK_TIMEOUT_MS = 10_000;
export const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
// Measured on 2026-12-26. All free models share the account's daily quota: they cover a model that is down, not more messages.
export const OPENROUTER_FALLBACK_MODELS = ["prime-intellect/intellect-4:free", "particle-ai/particle-1:free"];
// These refuse a request with reasoning turned off.
export const OPENROUTER_REASONING_MODELS = new Set(["prime-intellect/intellect-4:free"]);
// Cloudflare Workers AI, on the free plan. They share 10,000 neurons a day, about 150 messages, renewed at midnight UTC.
// Measured on 2026-12-27: GLM speaks as the lead in 2.5 s and judges worse; Gemma judges well and hangs when it has to answer with an empty list.
export const CLOUDFLARE_LEAD_MODEL = "zai-org/glm-4.7-flash";
export const CLOUDFLARE_JUDGE_MODEL = "google/gemma-4-26b-a4b-it";
// Vercel AI Gateway, measured on 2026-12-26. Both providers may keep the conversations to improve their models.
export const AI_GATEWAY_FREE_MODELS = ["reflection/beam-contributor", "nvidia/nemotron-3.5-lightning-free"];
// These always reason; the other ones run without it.
export const AI_GATEWAY_REASONING_MODELS = new Set(["reflection/beam-contributor"]);
// These ignore the response format of the request, so the schema also goes in the instructions.
export const AI_GATEWAY_SCHEMA_IN_PROMPT_MODELS = new Set(["nvidia/nemotron-3.5-lightning-free"]);
export const DEFAULT_MAX_OUTPUT_TOKENS = 900;
// A lead case carries six clues and the hints; the default would cut its JSON.
export const LEAD_CASE_MAX_OUTPUT_TOKENS = 1_600;
// Past this, no other model is asked for the case and the written one opens the conversation.
export const LEAD_CASE_DEADLINE_MS = 25_000;
// The database allows one open AI call per user: the opening waits for the one in progress, such as the warmup, before the written case.
export const AI_BUSY_RETRY_MS = 1_500;
export const AI_BUSY_WAIT_LIMIT_MS = 15_000;
// The longest of 454 level 2 replies had 414 characters. Beyond this the model is repeating itself, so the next one answers.
export const LEAD_REPLY_MAX_CHARACTERS = 600;
export const UNSUPPORTED_GROQ_STRUCTURED_OUTPUT_MODELS = new Set([
  "llama-3.3-70b-versatile",
]);

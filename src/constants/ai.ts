export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
export const NVIDIA_API_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
export const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
export const DEFAULT_MAX_OUTPUT_TOKENS = 900;
export const UNSUPPORTED_GROQ_STRUCTURED_OUTPUT_MODELS = new Set([
  "llama-3.3-70b-versatile",
]);

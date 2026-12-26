export const AI_USAGE_TIME_ZONE = "America/Sao_Paulo";
export const AI_ATTEMPT_TIMEOUT_MS = 60_000;
// A call still open this long after its deadline belongs to a server that died: nobody is waiting for its answer anymore.
export const AI_ATTEMPT_ABANDONED_GRACE_MS = 30_000;
export const AI_USAGE_PAGE_SIZE = 20;
export const AI_TOKEN_LIMIT_MAX = 2_147_483_647;
// Enable only after per-user provider credentials and routing exist (docs/backlog.md).
export const PERSONAL_AI_PROVIDER_ENABLED = false;

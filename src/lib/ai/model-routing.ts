import { AI_MODEL_PAUSE_MS, AI_MODEL_RESPONSE_TIMEOUT_MS, WEAK_JUDGE_MODELS } from "@/constants/ai";

// The provider refused what was asked, not the model: another request may work, so the model keeps its place.
const REQUEST_ERRORS = new Set([400, 413, 422]);
// Kept per server instance. Another instance only finds out by being refused once, which takes less than half a second.
const pausedUntil = new Map<string, number>();

function pauseModel(name: string, reason: { status?: number; retryAfter?: string | null }) {
  const requested = Number(reason.retryAfter) * 1_000;
  const pauseMs = requested > 0 ? requested : AI_MODEL_PAUSE_MS;
  pausedUntil.set(name, Date.now() + pauseMs);
  console.error("AI model paused.", { model: name, status: reason.status ?? "timeout", pauseMs });
}

// A paused model goes to the end instead of leaving, so it is still tried when every other one fails.
export function availableFirst<Model extends { name: string }>(models: Model[]): Model[] {
  const now = Date.now();
  const available: Model[] = [];
  const paused: Model[] = [];
  for (const model of models) ((pausedUntil.get(model.name) ?? 0) > now ? paused : available).push(model);
  return [...available, ...paused];
}

// The turn already reserved its first call for one model, so that one starts even if another message paused it meanwhile.
export function startingWith<Model extends { name: string }>(models: Model[], reserved: string | undefined): Model[] {
  const first = models.find(({ name }) => name === reserved);
  return first ? [first, ...models.filter((model) => model !== first)] : models;
}

// The ones that may speak as the lead of a sale: a weak one makes up stories, and the case has written lines. When they are all weak, they stay.
export function leadVoices<Model extends { name: string }>(models: Model[]): Model[] {
  const good = models.filter(({ name }) => !WEAK_JUDGE_MODELS.some((weak) => name.includes(weak)));
  return good.length ? good : models;
}

// Every provider call of the model goes through here, so all AI features share the same pauses.
export function routedFetch(name: string, timeoutMs = AI_MODEL_RESPONSE_TIMEOUT_MS): typeof fetch {
  return async (input, init) => {
    // Shorter than the attempt's own limit: a hung model frees the message for the next one instead of locking the user's AI.
    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      const response = await fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
      if (REQUEST_ERRORS.has(response.status)) console.error("AI request refused.", { model: name, status: response.status });
      else if (!response.ok) pauseModel(name, { status: response.status, retryAfter: response.headers.get("retry-after") });
      return response;
    } catch (error) {
      if (timeout.aborted && !init?.signal?.aborted) pauseModel(name, {});
      throw error;
    }
  };
}

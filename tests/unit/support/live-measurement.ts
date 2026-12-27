import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import { z } from "zod";
import { demoTenantConfig } from "@/constants/demo";
import type { Company } from "@/helpers/ai/diagnosis-prompts";
import { classifyMessage } from "@/lib/ai/lead-conversation";
import { buildAdminActor } from "./actors";
import type { SimulationHistoryMessage, TenantConfig } from "@/types/domain";

// Shared by the live measurements of the free conversations.
const REPORT_DIR = process.env.DIAGNOSIS_REPORT_DIR ?? "";
export const actor = buildAdminActor();
export const admission = (model: string) => ({ turnId: "live", attemptId: crypto.randomUUID(), model });
export const options = { actor, admitFallback: async (model: string) => admission(model) };

export type CompanyId = "real" | "demo" | "clinic";
const CLINIC: Company & Pick<TenantConfig, "icpCriteria"> = {
  market: "Odontologia", idealCustomerProfile: "Adultos que cuidam do sorriso e da saúde da boca",
  productPainPoints: ["Dor de dente", "Dentes manchados", "Medo de ir ao dentista"], decisionCriteria: ["Preço", "Confiança no dentista"],
  averageTicket: 900, icpCriteria: { segments: ["B2C"], size: null, redFlags: [] },
};
export function companies(): Record<CompanyId, Company & Pick<TenantConfig, "icpCriteria">> {
  // A missing file fails the run: measuring the demo twice would pass for three companies.
  return { demo: demoTenantConfig, clinic: CLINIC, real: JSON.parse(readFileSync(process.env.DIAGNOSIS_COMPANY_FILE ?? "", "utf8")) };
}

// Steps start 2 s apart, and at most three run at once: the pace of the calls would hold the others past their deadline.
let nextStart = 0;
let running = 0;
const queue: Array<() => void> = [];
export async function paced<T>(run: () => Promise<T>): Promise<T> {
  if (running >= 3) await new Promise<void>((resolve) => queue.push(resolve));
  else running += 1;
  try {
    const at = Math.max(Date.now(), nextStart);
    nextStart = at + 2_000;
    await new Promise((resolve) => setTimeout(resolve, at - Date.now()));
    return await run();
  } finally {
    const next = queue.shift();
    if (next) next();
    else running -= 1;
  }
}

// The provider refuses calls in bursts. The measurement waits inside the call, as if the refusal had not happened, and
// tells how long it waited, so the time of a turn can leave it out. The caller's own signal would expire while waiting.
const waiting = new AsyncLocalStorage<{ ms: number }>();
export async function withoutWaits<T>(run: (waited: () => number) => Promise<T>): Promise<T> {
  const store = { ms: 0 };
  return waiting.run(store, () => run(() => store.ms));
}
let nextCall = 0;
export function waitForProvider() {
  const send = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const store = waiting.getStore();
    const arrived = Date.now();
    for (let tries = 1; ; tries += 1) {
      const at = Math.max(Date.now(), nextCall);
      nextCall = at + 4_000;
      await new Promise((resolve) => setTimeout(resolve, at - Date.now()));
      const sent = Date.now();
      const response = await send(input, { ...init, signal: AbortSignal.timeout(30_000) });
      if (process.env.LIVE_CALL_LOG) appendFileSync(process.env.LIVE_CALL_LOG, `${new Date(sent).toISOString()} ${response.status} ${Date.now() - sent}\n`);
      if (response.status !== 429 || tries >= 100) {
        if (store) store.ms += sent - arrived;
        return response;
      }
      nextCall = Math.max(nextCall, Date.now() + 12_000);
    }
  });
}

export function report(name: string, data: unknown) {
  if (!REPORT_DIR) return;
  mkdirSync(REPORT_DIR, { recursive: true });
  writeFileSync(path.join(REPORT_DIR, `${name}.json`), JSON.stringify(data, null, 2));
}
export const saved = <T>(name: string): T => JSON.parse(readFileSync(path.join(REPORT_DIR, `${name}.json`), "utf8")) as T;

const sellerSchema = z.object({ message: z.string().trim().min(1).max(600) }).strict();
export async function sellerSays(system: string, history: SimulationHistoryMessage[]) {
  const prompt = JSON.stringify(history.map(({ role, content }) => ({ de: role === "assistant" ? "cliente" : "você", texto: content })));
  const result = await paced(() => classifyMessage({ schema: sellerSchema, system, prompt, sessionId: crypto.randomUUID() }, options));
  return result.intents.message;
}

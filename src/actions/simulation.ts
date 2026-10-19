"use server";

import { requireActionActor, actionErrorResult, actionValidationError } from "@/lib/auth/action-guard";
import { startSimulationAttemptSchema, restartSimulationAttemptSchema, syncSimulationClockSchema } from "@/lib/validation/simulation";
import { startSimulationAttempt, restartSimulationAttempt, syncSimulationClock, SimulationStateConflict } from "@/lib/supabase/simulation-store";
import type { CurrentActor } from "@/types/auth";
import type { z } from "zod";

async function runSimulationAction<T, R, S extends object>(
  input: unknown,
  schema: z.ZodType<T>,
  operation: (actor: CurrentActor, value: T) => Promise<R>,
  success: (result: R) => S
) {
  try {
    const actor = await requireActionActor("sdr");
    const parsed = schema.safeParse(input);
    if (!parsed.success) return actionValidationError(parsed.error);
    return { ok: true as const, ...success(await operation(actor, parsed.data)) };
  } catch (error) {
    if (error instanceof SimulationStateConflict) return { ok: false as const, code: error.code, attempt: error.attempt, journeyVersion: error.journeyVersion };
    return actionErrorResult(error, "Não foi possível sincronizar a tentativa.");
  }
}
const attemptResult = <T,>(attempt: T) => ({ attempt });
export async function startSimulationAttemptAction(input: unknown) { return runSimulationAction(input, startSimulationAttemptSchema, startSimulationAttempt, attemptResult); }
export async function restartSimulationAttemptAction(input: unknown) { return runSimulationAction(input, restartSimulationAttemptSchema, restartSimulationAttempt, attemptResult); }
export async function syncSimulationClockAction(input: unknown) { return runSimulationAction(input, syncSimulationClockSchema, syncSimulationClock, (result) => result); }

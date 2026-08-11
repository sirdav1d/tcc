import { vi } from "vitest";
import type { CurrentActor } from "@/lib/auth/current-user";

export function mockActionGuard(actor: CurrentActor, errorMessage: string) {
  const requireActionActor = vi.fn().mockResolvedValue(actor);

  vi.doMock("@/lib/auth/action-guard", () => ({
    requireActionActor,
    actionValidationError: () => ({ ok: false as const, error: "Dados inválidos." }),
    actionErrorResult: () => ({ ok: false as const, error: errorMessage }),
  }));

  return requireActionActor;
}

export function resetActionTestModules(mockPaths: string[]) {
  vi.doUnmock("@/lib/auth/action-guard");
  for (const mockPath of mockPaths) vi.doUnmock(mockPath);
  vi.doUnmock("next/cache");
  vi.resetModules();
  vi.restoreAllMocks();
}

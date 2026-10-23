import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAdminActor, buildSdrActor } from "./support/actors";

const redirectSignal = new Error("redirect");

afterEach(() => {
  vi.doUnmock("@/lib/auth/current-user");
  vi.doUnmock("next/navigation");
  vi.resetModules();
  vi.restoreAllMocks();
});

describe("page auth guards", () => {
  it("returns the authenticated actor for the shared private layout", async () => {
    const actor = buildAdminActor();
    const setup = await mockPageGuard(actor);
    await expect(setup.requirePrivateSession()).resolves.toBe(actor);
    expect(setup.getCurrentActor).toHaveBeenCalledOnce();
  });

  it("returns an authorized page actor", async () => {
    const actor = buildAdminActor();
    const setup = await mockPageGuard(actor);

    await expect(setup.requirePageActor("admin", "/dashboard")).resolves.toBe(actor);
    expect(setup.getCurrentActor).toHaveBeenCalledWith("admin");
    expect(setup.assertActorRole).toHaveBeenCalledWith(actor, "admin");
  });

  it.each([
    ["authentication", "AuthenticationRequiredError", "/auth?next=%2Fsdr"],
    ["authorization", "AuthorizationError", "/sdr?error=forbidden"],
    ["configuration", "AuthConfigurationError", "/auth?error=configuration&next=%2Fsdr"],
  ] as const)("redirects page requests after %s failures", async (_, errorName, target) => {
    const setup = await mockPageGuardError(errorName);

    await expect(setup.requirePageActor("admin", "/sdr")).rejects.toBe(redirectSignal);
    expect(setup.redirect).toHaveBeenCalledWith(target);
  });

  it.each([
    ["AuthenticationRequiredError", "/auth?next=/dashboard"],
    ["AuthConfigurationError", "/auth?error=configuration&next=/dashboard"],
  ] as const)("redirects private layouts after %s", async (errorName, target) => {
    const setup = await mockPageGuardError(errorName);

    await expect(setup.requirePrivateSession()).rejects.toBe(redirectSignal);
    expect(setup.redirect).toHaveBeenCalledWith(target);
  });
});

describe("route and action auth guards", () => {
  it("checks the requested role before returning route and action actors", async () => {
    const actor = buildSdrActor();
    const setup = await mockAuthGuards(actor);

    await expect(setup.requireRouteActor("sdr")).resolves.toBe(actor);
    await expect(setup.requireActionActor("sdr")).resolves.toBe(actor);
    expect(setup.getCurrentActor).toHaveBeenNthCalledWith(1, "sdr");
    expect(setup.getCurrentActor).toHaveBeenNthCalledWith(2, "sdr");
    expect(setup.assertActorRole).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["AuthenticationRequiredError", 401],
    ["AuthorizationError", 403],
    ["ProfileProvisioningError", 409],
    ["AuthConfigurationError", 503],
  ] as const)("maps %s to the matching HTTP status", async (errorName, status) => {
    const setup = await mockAuthGuards(buildAdminActor());
    const error = new setup.errors[errorName]();

    expect(setup.authRouteErrorResponse(error)?.status).toBe(status);
  });

  it("keeps unknown route errors for the caller and converts action errors to safe failures", async () => {
    const setup = await mockAuthGuards(buildAdminActor());

    expect(setup.authRouteErrorResponse(new Error("unexpected"))).toBeNull();
    expect(setup.actionErrorResult(new Error("unexpected"), "Falha segura.")).toEqual({
      ok: false,
      error: "Falha segura.",
    });
    expect(setup.actionValidationError(new setup.z.ZodError([]))).toMatchObject({
      ok: false,
      error: "Dados inválidos.",
    });
  });
});

type GuardErrorName =
  | "AuthenticationRequiredError"
  | "AuthorizationError"
  | "AuthConfigurationError";

async function mockPageGuard(actor: ReturnType<typeof buildAdminActor>) {
  return mockPageGuardSetup(vi.fn().mockResolvedValue(actor));
}

async function mockPageGuardError(errorName: GuardErrorName) {
  const auth = await vi.importActual<typeof import("@/lib/auth/current-user")>(
    "@/lib/auth/current-user"
  );
  return mockPageGuardSetup(vi.fn().mockRejectedValue(new auth[errorName]()));
}

async function mockPageGuardSetup(getCurrentActor: ReturnType<typeof vi.fn>) {
  const auth = await vi.importActual<typeof import("@/lib/auth/current-user")>(
    "@/lib/auth/current-user"
  );
  const redirect = vi.fn(() => {
    throw redirectSignal;
  });
  const assertActorRole = vi.fn();

  vi.doMock("@/lib/auth/current-user", () => ({ ...auth, getCurrentActor, assertActorRole }));
  vi.doMock("next/navigation", () => ({ redirect }));
  const pageGuard = await import("@/lib/auth/page-guard");

  return { ...pageGuard, getCurrentActor, assertActorRole, redirect };
}

async function mockAuthGuards(actor: ReturnType<typeof buildAdminActor>) {
  const auth = await vi.importActual<typeof import("@/lib/auth/current-user")>(
    "@/lib/auth/current-user"
  );
  const getCurrentActor = vi.fn().mockResolvedValue(actor);
  const assertActorRole = vi.fn();

  vi.doMock("@/lib/auth/current-user", () => ({ ...auth, getCurrentActor, assertActorRole }));
  const routeGuard = await import("@/lib/auth/route-guard");
  const actionGuard = await import("@/lib/auth/action-guard");
  const z = await import("zod");

  return {
    ...routeGuard,
    ...actionGuard,
    errors: auth,
    getCurrentActor,
    assertActorRole,
    z,
  };
}

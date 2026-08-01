import { afterEach, describe, expect, it, vi } from "vitest";
import { demoTenant, demoUsers } from "@/constants/demo";
import { getOperationalReadiness } from "@/lib/ops/readiness";

const completeEnv = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-secret",
  AI_LIVE_MODE: "true",
  GROQ_API_KEY: "groq-secret",
  OPENROUTER_API_KEY: "openrouter-secret",
  OPENROUTER_MODEL: "openai/gpt-oss-20b:free",
};

describe("operational readiness", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/auth/route-guard");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("reports all production integrations as ready with complete configuration", () => {
    const readiness = getOperationalReadiness(
      completeEnv,
      new Date("2026-06-27T20:00:00.000Z")
    );

    expect(readiness.status).toBe("ready");
    expect(readiness.generatedAt).toBe("2026-06-27T20:00:00.000Z");
    expect(readiness.checks.every((check) => check.status === "ready")).toBe(true);
  });

  it("reports missing operational secrets by name without exposing values", () => {
    const readiness = getOperationalReadiness({
      NEXT_PUBLIC_SUPABASE_URL: completeEnv.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
        completeEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      AI_LIVE_MODE: "true",
      GROQ_API_KEY: completeEnv.GROQ_API_KEY,
      OPENROUTER_API_KEY: completeEnv.OPENROUTER_API_KEY,
      OPENROUTER_MODEL: completeEnv.OPENROUTER_MODEL,
    });
    const serialized = JSON.stringify(readiness);

    expect(readiness.status).toBe("blocked");
    expect(readiness.checks.find((check) => check.id === "supabase")?.missingEnv).toEqual([
      "SUPABASE_SERVICE_ROLE_KEY",
    ]);
    expect(serialized).not.toContain(completeEnv.GROQ_API_KEY);
    expect(serialized).not.toContain(completeEnv.OPENROUTER_API_KEY);
  });

  it("blocks paid OpenRouter fallback models and Vercel AI Gateway env", () => {
    const readiness = getOperationalReadiness({
      ...completeEnv,
      OPENROUTER_MODEL: "openai/gpt-oss-120b",
      AI_GATEWAY_API_KEY: "gateway-secret",
    });
    const ai = readiness.checks.find((check) => check.id === "ai");

    expect(readiness.status).toBe("blocked");
    expect(ai?.status).toBe("blocked");
    expect(ai?.summary).toBe(
      "AI Gateway da Vercel foi detectado, mas o projeto deve usar AI SDK direto."
    );
    expect(ai?.details).toContain(
      "`OPENROUTER_MODEL` precisa apontar para um modelo gratuito `:free`."
    );
    expect(ai?.details).toContain("AI_GATEWAY_API_KEY deve ser removida para evitar AI Gateway.");
    expect(JSON.stringify(readiness)).not.toContain("gateway-secret");
  });

  it("blocks Groq models known to reject structured json_schema output", () => {
    const readiness = getOperationalReadiness({
      ...completeEnv,
      GROQ_MODEL: "llama-3.3-70b-versatile",
    });
    const ai = readiness.checks.find((check) => check.id === "ai");

    expect(readiness.status).toBe("blocked");
    expect(ai?.status).toBe("blocked");
    expect(ai?.summary).toBe(
      "Modelo Groq configurado não suporta saída estruturada exigida pelo simulador."
    );
    expect(ai?.details).toContain(
      "GROQ_MODEL=llama-3.3-70b-versatile não suporta saída estruturada json_schema."
    );
  });

  it("protects the readiness API with admin route auth", async () => {
    const requireRouteActor = vi.fn().mockResolvedValue({
      user: demoUsers[0],
      tenant: demoTenant,
      supabaseUserId: demoUsers[0].id,
      demoMode: false,
    });

    vi.doMock("@/lib/auth/route-guard", () => ({
      requireRouteActor,
      authRouteErrorResponse: vi.fn(() => null),
    }));

    const { GET } = await import("@/app/api/admin/readiness/route");
    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(requireRouteActor).toHaveBeenCalledWith("admin");
    expect(payload.checks.map((check: { id: string }) => check.id)).toEqual([
      "supabase",
      "ai",
    ]);
  });
});

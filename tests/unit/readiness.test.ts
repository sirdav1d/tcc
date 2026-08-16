import { afterEach, describe, expect, it, vi } from "vitest";
import { getOperationalReadiness } from "@/lib/ops/readiness";
import { buildAdminActor } from "./support/actors";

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

  it.each([
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ] as const)("blocks readiness when %s is blank", (name) => {
    const readiness = getOperationalReadiness({ ...completeEnv, [name]: "   " });
    const supabase = readiness.checks.find((check) => check.id === "supabase");

    expect(readiness.status).toBe("blocked");
    expect(supabase).toMatchObject({ status: "blocked", missingEnv: [name] });
  });

  it("names absent primary and fallback credentials without exposing configured values", () => {
    const readiness = getOperationalReadiness({
      ...completeEnv,
      GROQ_API_KEY: "",
      OPENROUTER_API_KEY: "",
    });
    const ai = readiness.checks.find((check) => check.id === "ai");

    expect(readiness.status).toBe("blocked");
    expect(ai).toMatchObject({
      status: "blocked",
      missingEnv: ["GROQ_API_KEY", "OPENROUTER_API_KEY"],
    });
    expect(JSON.stringify(readiness)).not.toContain("service-role-secret");
  });

  it("warns when compatible providers are configured but live AI is disabled", () => {
    const readiness = getOperationalReadiness({ ...completeEnv, AI_LIVE_MODE: "false" });
    const ai = readiness.checks.find((check) => check.id === "ai");

    expect(readiness.status).toBe("warning");
    expect(ai).toMatchObject({ status: "warning", missingEnv: [] });
  });

  it("blocks a configured fallback whose model is absent", () => {
    const readiness = getOperationalReadiness({ ...completeEnv, OPENROUTER_MODEL: undefined });
    const ai = readiness.checks.find((check) => check.id === "ai");

    expect(readiness.status).toBe("blocked");
    expect(ai).toMatchObject({ status: "blocked" });
    expect(ai?.details).toContain(
      "`OPENROUTER_MODEL` precisa apontar para um modelo gratuito `:free`."
    );
  });

  it.each([
    {
      name: "paid OpenRouter fallback models and Vercel AI Gateway env",
      env: {
        OPENROUTER_MODEL: "openai/gpt-oss-120b",
        AI_GATEWAY_API_KEY: "gateway-secret",
      },
      summary: "AI Gateway da Vercel foi detectado, mas o projeto deve usar AI SDK direto.",
      details: [
        "`OPENROUTER_MODEL` precisa apontar para um modelo gratuito `:free`.",
        "AI_GATEWAY_API_KEY deve ser removida para evitar AI Gateway.",
      ],
      secret: "gateway-secret",
    },
    {
      name: "Groq models known to reject structured json_schema output",
      env: { GROQ_MODEL: "llama-3.3-70b-versatile" },
      summary: "Modelo Groq configurado não suporta saída estruturada exigida pelo simulador.",
      details: ["GROQ_MODEL=llama-3.3-70b-versatile não suporta saída estruturada json_schema."],
    },
  ])("blocks $name", ({ env, summary, details, secret }) => {
    const readiness = getOperationalReadiness({ ...completeEnv, ...env });
    const ai = readiness.checks.find((check) => check.id === "ai");

    expect(readiness.status).toBe("blocked");
    expect(ai).toMatchObject({ status: "blocked", summary });
    for (const detail of details) expect(ai?.details).toContain(detail);
    if (secret) expect(JSON.stringify(readiness)).not.toContain(secret);
  });

  it("returns only readiness check IDs and statuses to an authorized admin", async () => {
    const requireRouteActor = vi.fn().mockResolvedValue(buildAdminActor());

    vi.doMock("@/lib/auth/route-guard", () => ({
      requireRouteActor,
      authRouteErrorResponse: vi.fn(() => null),
    }));

    const { GET } = await import("@/app/api/admin/readiness/route");
    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(requireRouteActor).toHaveBeenCalledWith("admin");
    expect(payload).toEqual({
      status: expect.any(String),
      generatedAt: expect.any(String),
      checks: [
        { id: "supabase", status: expect.any(String) },
        { id: "ai", status: expect.any(String) },
      ],
    });
  });

  it("returns the known authorization response without environment values", async () => {
    const secret = "service-role-secret";
    vi.doMock("@/lib/auth/route-guard", () => ({
      requireRouteActor: vi.fn().mockRejectedValue(new Error("forbidden")),
      authRouteErrorResponse: vi.fn(() => new Response(JSON.stringify({ code: "forbidden" }), { status: 403 })),
    }));
    const { GET } = await import("@/app/api/admin/readiness/route");

    const response = await GET();
    const body = await response.text();

    expect(response.status).toBe(403);
    expect(body).not.toContain(secret);
  });
});

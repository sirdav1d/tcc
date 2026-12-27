import { afterEach, describe, expect, it, vi } from "vitest";
import { getOperationalReadiness } from "@/lib/ops/readiness";
import { buildAdminActor } from "./support/actors";

const completeEnv = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-secret",
  AI_LIVE_MODE: "true",
  NVIDIA_API_KEY: "nvidia-secret",
  GROQ_API_KEY: "groq-secret",
  OPENROUTER_API_KEY: "openrouter-secret",
  OPENROUTER_MODEL: "openai/gpt-oss-20b:free",
  AI_GATEWAY_API_KEY: "gateway-secret",
  CLOUDFLARE_API_KEY: "cloudflare-secret",
  CLOUDFLARE_ACCOUNT_ID: "cloudflare-account",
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
      NVIDIA_API_KEY: completeEnv.NVIDIA_API_KEY,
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
    expect(serialized).not.toContain(completeEnv.NVIDIA_API_KEY);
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
    const { readiness, ai } = getAiReadiness({ NVIDIA_API_KEY: "", GROQ_API_KEY: "", OPENROUTER_API_KEY: "", AI_GATEWAY_API_KEY: "", CLOUDFLARE_API_KEY: "", CLOUDFLARE_ACCOUNT_ID: "" });

    expect(readiness.status).toBe("blocked");
    expect(ai).toMatchObject({
      status: "blocked",
      missingEnv: ["NVIDIA_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "CLOUDFLARE_API_KEY", "CLOUDFLARE_ACCOUNT_ID", "AI_GATEWAY_API_KEY"],
    });
    expect(JSON.stringify(readiness)).not.toContain("service-role-secret");
  });

  it("warns when compatible providers are configured but live AI is disabled", () => {
    const { readiness, ai } = getAiReadiness({ AI_LIVE_MODE: "false" });

    expect(readiness.status).toBe("warning");
    expect(ai).toMatchObject({ status: "warning", missingEnv: [] });
  });

  it("uses the same explicit free default as model selection when no override exists", () => {
    const { readiness, ai } = getAiReadiness({ OPENROUTER_MODEL: undefined });

    expect(readiness.status).toBe("ready");
    expect(ai).toMatchObject({ status: "ready" });
    expect(ai?.missingEnv).toEqual([]);
  });

  it.each([
    {
      name: "paid OpenRouter fallback models",
      env: { OPENROUTER_MODEL: "openai/gpt-oss-120b" },
      secret: "gateway-secret",
    },
    {
      name: "Groq models known to reject structured json_schema output",
      env: { GROQ_MODEL: "llama-3.3-70b-versatile" },
    },
  ])("blocks $name", ({ env, secret }) => {
    const { readiness, ai } = getAiReadiness({ ...env });

    expect(readiness.status).toBe("blocked");
    expect(ai).toMatchObject({ status: "blocked", missingEnv: [] });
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

function getAiReadiness(overrides: Record<string, string | undefined>) {
  const readiness = getOperationalReadiness({ ...completeEnv, ...overrides });
  return { readiness, ai: readiness.checks.find((check) => check.id === "ai") };
}

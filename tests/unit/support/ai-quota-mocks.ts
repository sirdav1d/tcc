import { vi } from "vitest";

// Only external persistence/auth are stubbed; tests exercise the real admission wrapper.
vi.mock("@/lib/supabase/admin-client", () => ({
  createAdminSupabaseClient: () => ({ rpc: async () => ({ data: { admitted: true }, error: null }) }),
}));
vi.mock("@/lib/auth/current-user", async (original) => ({
  ...await original<typeof import("@/lib/auth/current-user")>(),
  getCurrentActor: async () => (await import("./actors")).buildAdminActor(),
}));

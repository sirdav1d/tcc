import { demoTenant, demoUsers } from "@/constants/demo";
import type { CurrentActor } from "@/lib/auth/current-user";

export function buildAdminActor(overrides: Partial<CurrentActor> = {}): CurrentActor {
  return {
    user: demoUsers[0],
    tenant: demoTenant,
    supabaseUserId: demoUsers[0].id,
    demoMode: false,
    ...overrides,
  };
}

export function buildSdrActor(overrides: Partial<CurrentActor> = {}): CurrentActor {
  return {
    user: demoUsers[1],
    tenant: demoTenant,
    supabaseUserId: demoUsers[1].id,
    demoMode: false,
    ...overrides,
  };
}

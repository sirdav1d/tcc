import type { AppUser, Tenant } from "./domain";

export type CurrentActor = {
  user: AppUser;
  tenant: Tenant;
  supabaseUserId: string | null;
  demoMode: boolean;
};


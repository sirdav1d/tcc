import "server-only";
import { cache } from "react";
import { assertActorRole } from "@/lib/auth/current-user";
import { getTenantConfig } from "@/lib/supabase/read-store";
import { hasRegisteredSellers } from "@/lib/supabase/sellers-read-store";
import { createTenantConfigDraft, toSavableTenantConfig } from "@/helpers/tenant-config/brief";
import type { CurrentActor } from "@/types/auth";
import type { ManagerSetup } from "@/types/manager-setup";

export const getManagerSetupForActor = cache(async (actor: CurrentActor): Promise<ManagerSetup> => {
  assertActorRole(actor, "admin");
  const [config, sellersRegistered] = await Promise.all([getTenantConfig(actor), hasRegisteredSellers(actor)]);
  return { contextConfigured: Boolean(toSavableTenantConfig(createTenantConfigDraft(config))), sellersRegistered };
});

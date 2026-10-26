import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { ManagerShell } from "@/components/layout/manager-shell";
import { requirePrivateSession } from "@/lib/auth/page-guard";
import { getManagerSetupForActor } from "@/lib/supabase/manager-setup-store";

export default async function PrivateLayout({ children }: { children: ReactNode }) {
  const actor = await requirePrivateSession();
  if (actor.user.role === "admin") {
    const setup = await getManagerSetupForActor(actor);
    return <ManagerShell userName={actor.user.fullName} avatarId={actor.user.avatarId} setup={setup}>{children}</ManagerShell>;
  }
  return <AppShell>{children}</AppShell>;
}

import type { ReactNode } from "react";
import { AfterLoader } from "@/components/brand/after-loader";
import { loaderSentAt } from "@/components/brand/loaded-page";
import { AppShell } from "@/components/layout/app-shell";
import { ManagerShell } from "@/components/layout/manager-shell";
import { requirePrivateSession } from "@/lib/auth/page-guard";
import { getManagerSetupForActor } from "@/lib/supabase/manager-setup-store";

export default async function PrivateLayout({ children }: { children: ReactNode }) {
  const actor = await requirePrivateSession();
  const setup = actor.user.role === "admin" ? await getManagerSetupForActor(actor) : null;
  loaderSentAt();
  // Coming from the sign-in, the loader of that screen finishes before this one takes its place.
  return <AfterLoader>
    {setup ? <ManagerShell userName={actor.user.fullName} avatarId={actor.user.avatarId} setup={setup}>{children}</ManagerShell> : <AppShell>{children}</AppShell>}
  </AfterLoader>;
}

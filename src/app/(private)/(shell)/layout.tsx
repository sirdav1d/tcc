import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";

export default function PrivateShellLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

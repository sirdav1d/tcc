import type { ReactNode } from "react";
import { requirePrivateSession } from "@/lib/auth/page-guard";

export default async function PrivateLayout({ children }: { children: ReactNode }) {
  await requirePrivateSession();

  return children;
}

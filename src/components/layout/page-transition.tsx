"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <div key={pathname} className="private-page-transition flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>;
}

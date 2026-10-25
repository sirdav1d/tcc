"use client";

import { createContext, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

type BreadcrumbDetail = { label: string; onNavigateBack: () => void };

export const ManagerBreadcrumbContext = createContext<{
  detail: BreadcrumbDetail | null;
  setDetail: Dispatch<SetStateAction<BreadcrumbDetail | null>>;
} | null>(null);

export function ManagerBreadcrumbProvider({ children }: { children: ReactNode }) {
  const [detail, setDetail] = useState<BreadcrumbDetail | null>(null);
  const value = useMemo(() => ({ detail, setDetail }), [detail]);
  return <ManagerBreadcrumbContext value={value}>{children}</ManagerBreadcrumbContext>;
}

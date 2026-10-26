"use client";

import { useContext, useEffect, useRef } from "react";
import { ManagerBreadcrumbContext } from "@/providers/manager-breadcrumb-provider";

export function useManagerBreadcrumbDetail(label: string | null, onNavigateBack: () => void) {
  const context = useContext(ManagerBreadcrumbContext);
  const setDetail = context?.setDetail;
  const navigate = useRef(onNavigateBack);
  useEffect(() => { navigate.current = onNavigateBack; }, [onNavigateBack]);
  useEffect(() => {
    if (!setDetail) return;
    setDetail(label === null ? null : { label, onNavigateBack: () => navigate.current() });
    return () => setDetail(null);
  }, [label, setDetail]);
}

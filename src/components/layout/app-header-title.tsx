"use client";

import { usePathname } from "next/navigation";
import { COMPANY_CONTEXT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";

const pageTitles: Record<string, string> = {
  "/dashboard": "Learning analytics",
  [COMPANY_CONTEXT_PATH]: COMPANY_CONTEXT_LABEL,
  "/sdr": "Arena de treino SDR",
  "/perfil": "Perfil",
};

export function AppHeaderTitle() {
  const pathname = usePathname();
  const title = pageTitles[pathname];
  if (!title) return null;

  return (
    <h1 className="min-w-0 text-sm font-semibold sm:text-base">
      {title}
    </h1>
  );
}

"use client";

import { usePathname } from "next/navigation";

const pageTitles: Record<string, string> = {
  "/dashboard": "Learning analytics",
  "/dashboard/configuracao": "Configure o treino da sua empresa",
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

"use client";

import { SIMULATOR_PATH } from "@/constants/simulation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Building2, Gamepad2, UserRound } from "lucide-react";
import { COMPANY_CONTEXT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Performance", icon: BarChart3 },
  { href: SIMULATOR_PATH, label: "Simulador", icon: Gamepad2 },
  { href: COMPANY_CONTEXT_PATH, label: COMPANY_CONTEXT_LABEL, icon: Building2 },
  { href: "/perfil", label: "Perfil", icon: UserRound },
];

export function AppNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegação da aplicação" className="flex min-w-max gap-1 px-1">
      {navItems.map(({ href, icon: Icon, label }) => {
        const isCurrent = pathname === href;

        return (
          <Link
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "brand-content-motion inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-1.5 text-xs font-medium transition-colors duration-(--motion-fast) sm:text-sm lg:px-3",
              isCurrent
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            href={href}
            key={href}
          >
            <Icon aria-hidden="true" className="hidden size-4 lg:block" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

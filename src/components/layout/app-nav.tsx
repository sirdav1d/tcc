"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Gamepad2, Settings, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Performance", icon: BarChart3 },
  { href: "/dashboard/configuracao", label: "Método", icon: Settings },
  { href: "/sdr", label: "Simulador", icon: Gamepad2 },
  { href: "/validacao-tam", label: "Validação", icon: ShieldCheck },
];

export function AppNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegação da aplicação" className="-mx-1 flex min-w-max gap-1 px-1">
      {navItems.map(({ href, icon: Icon, label }) => {
        const isCurrent = pathname === href;

        return (
          <Link
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "brand-content-motion inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors duration-(--motion-fast)",
              isCurrent
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            href={href}
            key={href}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

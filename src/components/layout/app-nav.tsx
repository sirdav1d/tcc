"use client";

import { SidebarGroup, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { BarChart3, Building2, Gamepad2, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/dashboard", label: "Performance", icon: BarChart3 },
  { href: "/sdr", label: "Simulador", icon: Gamepad2 },
  { href: "/dashboard/configuracao", label: "Configuração de contexto", icon: Building2 },
  { href: "/perfil", label: "Perfil", icon: UserRound },
];

export function AppNav() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  return (
    <nav aria-label="Navegação da aplicação">
      <SidebarGroup>
        <SidebarMenu className="gap-1">
          {navItems.map(({ href, icon: Icon, label }) => {
            const isCurrent = pathname === href;

            return (
              <SidebarMenuItem key={href}>
                <SidebarMenuButton asChild isActive={isCurrent} tooltip={label}>
                  <Link aria-label={label} aria-current={isCurrent ? "page" : undefined} href={href} onClick={() => setOpenMobile(false)}>
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroup>
    </nav>
  );
}

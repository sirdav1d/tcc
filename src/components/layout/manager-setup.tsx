"use client";

import Link from "next/link";
import { Circle, CircleCheck } from "lucide-react";
import { SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { SELLERS_PATH } from "@/constants/sellers";
import type { ManagerSetup } from "@/types/manager-setup";

export function ManagerSetupSteps({ setup }: { setup: ManagerSetup }) {
  const { setOpenMobile } = useSidebar();
  const steps = [
    { href: COMPANY_CONTEXT_PATH, label: "Configurar contexto", completed: setup.contextConfigured },
    { href: SELLERS_PATH, label: "Cadastrar vendedores", completed: setup.sellersRegistered },
  ];
  const nextStep = steps.find((step) => !step.completed)?.href;
  if (!nextStep) return null;
  return <nav aria-label="Primeiros passos" className="flex flex-col gap-2">
    <SidebarGroupLabel className="h-4 px-3.5 text-[11px] uppercase group-data-[collapsible=icon]:-mt-4">Primeiros passos</SidebarGroupLabel>
    <SidebarMenu className="gap-1">
      {steps.map(({ href, label, completed }) => {
        const status = `${label}: ${completed ? "concluído" : "pendente"}`;
        return <SidebarMenuItem key={href} className="w-full">
          <SidebarMenuButton asChild tooltip={status} className="h-9 px-3.5 py-2.5 text-xs group-data-[collapsible=icon]:h-9! group-data-[collapsible=icon]:w-full! group-data-[collapsible=icon]:px-3.5! group-data-[collapsible=icon]:py-2.5!">
            <Link href={href} aria-label={status} aria-current={href === nextStep ? "step" : undefined} onClick={() => setOpenMobile(false)}>
              {completed ? <CircleCheck aria-hidden="true" className="text-sidebar-success" /> : <Circle aria-hidden="true" className="text-sidebar-foreground/50" />}
              <span data-completed={completed} className="manager-setup-label transition-[translate,opacity] duration-200 ease-[var(--ease-standard)] group-data-[collapsible=icon]:-translate-y-2 group-data-[collapsible=icon]:opacity-0">{label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>;
      })}
    </SidebarMenu>
  </nav>;
}

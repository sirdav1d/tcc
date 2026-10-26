"use client";

import { SIMULATOR_PATH } from "@/constants/simulation";
import { signOutAction } from "@/actions/auth";
import { BrandMark } from "@/components/brand/brand-mark";
import { ManagerSetupSteps } from "@/components/layout/manager-setup";
import { PageTransition } from "@/components/layout/page-transition";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { COMPANY_CONTEXT_LABEL, COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import { SELLERS_PATH } from "@/constants/sellers";
import { getProfileAvatar } from "@/helpers/profile-avatar";
import { Building2, ChevronDown, Gamepad2, LayoutDashboard, LogOut, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useContext, useState, type CSSProperties, type ReactNode } from "react";
import { ManagerBreadcrumbContext, ManagerBreadcrumbProvider } from "@/providers/manager-breadcrumb-provider";
import type { ManagerSetup } from "@/types/manager-setup";

const navigation = [
  { href: "/dashboard", label: "Visão geral", icon: LayoutDashboard },
  { href: COMPANY_CONTEXT_PATH, label: COMPANY_CONTEXT_LABEL, icon: Building2 },
  { href: SELLERS_PATH, label: "Vendedores", icon: Users },
  { href: SIMULATOR_PATH, label: "Simulador", icon: Gamepad2 },
];

export function ManagerShell({ children, userName, avatarId, setup }: { children: ReactNode; userName: string; avatarId?: string | null; setup: ManagerSetup }) {
  return (
    <ManagerBreadcrumbProvider><SidebarProvider className="[--header-height:72px] [--simulation-panel-offset:calc(var(--header-height)_+_166px)]" style={{ "--sidebar-width": "264px", "--sidebar-width-icon": "80px" } as CSSProperties}>
      <ManagerSidebar setup={setup} />
      <SidebarInset asChild><div className="min-w-0 bg-background md:pr-4">
        <ManagerHeader userName={userName} avatarId={avatarId} />
        <PageTransition>{children}</PageTransition>
      </div></SidebarInset>
    </SidebarProvider></ManagerBreadcrumbProvider>
  );
}

function ManagerHeader({ userName, avatarId }: { userName: string; avatarId?: string | null }) {
  return <header className="sticky top-0 z-30 flex h-(--header-height) shrink-0 items-center justify-between gap-3 bg-background px-4 md:pr-8 md:pl-10">
    <div className="flex min-w-0 items-center gap-4"><SidebarTrigger aria-label="Alternar navegação" /><Separator orientation="vertical" className="h-4 data-vertical:self-center" /><ManagerBreadcrumb /></div>
    <ManagerAccount userName={userName} avatarId={avatarId} />
  </header>;
}

function ManagerSidebar({ setup }: { setup: ManagerSetup }) {
  const pathname = usePathname();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const [prefetchPath, setPrefetchPath] = useState<string | null>(null);
  return (
    <Sidebar variant="floating" collapsible="icon" className="p-4 pr-0 [&_[data-slot=sidebar-inner]]:rounded-xl [&_[data-slot=sidebar-inner]]:shadow-none [&_[data-slot=sidebar-inner]]:ring-0">
      <SidebarHeader className="px-6 pt-6 pb-7">
        <Link className="block h-8 w-full overflow-hidden" aria-label="Página inicial" href="/"><BrandMark /></Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="gap-3 px-4.5">
          <SidebarGroupLabel className="h-4 px-3.5 text-[11px] uppercase group-data-[collapsible=icon]:-mt-4">Área do gestor</SidebarGroupLabel>
          <nav aria-label="Navegação do gestor"><SidebarMenu className="gap-1.5">
            {navigation.map(({ href, label, icon: Icon }) => (
              <SidebarMenuItem key={href} className="w-full">
                <SidebarMenuButton asChild isActive={pathname === href} tooltip={label} className="h-11 rounded-full p-3.5 text-sm group-data-[collapsible=icon]:h-11! group-data-[collapsible=icon]:w-full! group-data-[collapsible=icon]:p-3.5! [&_svg]:text-current data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground">
                  <Link href={href} prefetch={prefetchPath === href ? true : null} onMouseEnter={() => setPrefetchPath(href)} onFocus={() => setPrefetchPath(href)} aria-current={pathname === href ? "page" : undefined} onClick={() => setOpenMobile(false)}><Icon aria-hidden="true" /><span className="transition-[translate,opacity] duration-200 ease-[var(--ease-standard)] group-data-[collapsible=icon]:-translate-y-2 group-data-[collapsible=icon]:opacity-0">{label}</span></Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu></nav>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="px-4.5 pb-4">
        <ManagerSetupSteps setup={setup} />
        <form action={signOutAction} className="flex justify-center px-0.5">
          <Tooltip><TooltipTrigger asChild><Button type="submit" aria-label="Sair" variant="outline-destructive" className="mt-3 h-10 w-full overflow-hidden border-sidebar-border px-[11px] transition-[color,background-color,border-color,box-shadow,gap] duration-200 group-data-[collapsible=icon]:gap-0"><LogOut data-icon="inline-start" /><span className="max-w-8 overflow-hidden transition-[max-width,translate,opacity] duration-200 ease-[var(--ease-standard)] group-data-[collapsible=icon]:max-w-0 group-data-[collapsible=icon]:-translate-y-2 group-data-[collapsible=icon]:opacity-0">Sair</span></Button></TooltipTrigger><TooltipContent side="right" sideOffset={8} hidden={state !== "collapsed" || isMobile}>Sair</TooltipContent></Tooltip>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}

function ManagerBreadcrumb() {
  const pathname = usePathname();
  const label = navigation.find((item) => item.href === pathname)?.label ?? "Perfil";
  const context = useContext(ManagerBreadcrumbContext);
  const detail = pathname === SIMULATOR_PATH ? context?.detail : null;
  return <Breadcrumb className="min-w-0"><BreadcrumbList className="flex-nowrap text-xs">
    <BreadcrumbItem className="hidden shrink-0 sm:block"><BreadcrumbLink asChild><Link href="/dashboard">Área do gestor</Link></BreadcrumbLink></BreadcrumbItem>
    <BreadcrumbSeparator className="hidden sm:block" />
    <BreadcrumbItem className="shrink-0">{detail ? <BreadcrumbLink asChild><Link href={SIMULATOR_PATH} onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault(); detail.onNavigateBack();
    }}>{label}</Link></BreadcrumbLink> : <BreadcrumbPage>{label}</BreadcrumbPage>}</BreadcrumbItem>
    {detail && <><BreadcrumbSeparator /><BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate">{detail.label}</BreadcrumbPage></BreadcrumbItem></>}
  </BreadcrumbList></Breadcrumb>;
}

function ManagerAccount({ userName, avatarId }: { userName: string; avatarId?: string | null }) {
  const avatar = getProfileAvatar(avatarId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="plain" className="h-auto min-h-12 gap-4 px-5 py-2" aria-label="Abrir menu da conta">
          <span className="hidden gap-1 text-right sm:flex sm:flex-col"><span className="max-w-24 truncate text-sm font-normal lg:max-w-48" title={userName}>{userName}</span><span className="text-xs font-normal text-muted-foreground">Gestor</span></span>
          <Avatar>{avatar && <AvatarImage src={avatar.src} alt="" />}<AvatarFallback variant="interactive"><UserRound aria-hidden="true" className="size-4" /></AvatarFallback></Avatar><ChevronDown data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent variant="flush" align="end" sideOffset={8} className="min-w-44">
        <DropdownMenuGroup><DropdownMenuItem asChild className="min-h-10 gap-2 px-3"><Link href="/perfil"><UserRound />Meu perfil</Link></DropdownMenuItem></DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { BrandMark } from "@/components/brand/brand-mark";
import { AppNav } from "@/components/layout/app-nav";
import { AppHeaderTitle } from "@/components/layout/app-header-title";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenuButton, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <Sidebar aria-label="Menu principal" collapsible="icon" id="app-sidebar" role="complementary">
        <SidebarHeader className="h-(--app-header-height) shrink-0 border-b border-sidebar-border">
          <Link aria-label="Serious Game SDR" className="flex h-full items-center overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring [&>span]:shrink-0" href="/">
            <BrandMark />
          </Link>
        </SidebarHeader>
        <SidebarContent>
          <AppNav />
        </SidebarContent>
        <SidebarFooter className="border-t border-sidebar-border">
          <form action={signOutAction}>
            <SidebarMenuButton className="text-destructive hover:bg-destructive hover:text-destructive-foreground transition-colors duration-300" aria-label="Sair" tooltip="Sair" type="submit">
              <LogOut aria-hidden="true" />
              <span>Sair</span>
            </SidebarMenuButton>
          </form>
        </SidebarFooter>
      </Sidebar>
      <div className="flex min-w-0 flex-1 flex-col bg-background text-foreground">
        <header className="flex h-(--app-header-height) shrink-0 items-center gap-3 border-b px-4 lg:px-6">
          <SidebarTrigger aria-controls="app-sidebar" />
          <Suspense fallback={null}>
            <AppHeaderTitle />
          </Suspense>
        </header>
        {children}
      </div>
    </SidebarProvider>
  );
}

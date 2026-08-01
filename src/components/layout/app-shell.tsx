import Link from "next/link";
import type { ReactNode } from "react";
import {
  BarChart3,
  Gamepad2,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";

const navItems = [
  { href: "/dashboard", label: "Performance", icon: BarChart3 },
  { href: "/dashboard/configuracao", label: "Método", icon: Settings },
  { href: "/sdr", label: "Simulador", icon: Gamepad2 },
  { href: "/validacao-tam", label: "Validação", icon: ShieldCheck },
];

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/92 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <Link className="flex items-center gap-2 font-semibold" href="/">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              SG
            </span>
            Serious Game SDR
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Button asChild key={item.href} size="sm" variant="ghost">
                  <Link href={item.href}>
                    <Icon className="size-4" />
                    {item.label}
                  </Link>
                </Button>
              );
            })}
          </nav>
          <form action={signOutAction}>
            <Button size="sm" type="submit" variant="outline">
              Sair
            </Button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}

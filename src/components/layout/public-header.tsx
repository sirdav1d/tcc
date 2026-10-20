"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { motion } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";
import { NavigationMenu, NavigationMenuItem, NavigationMenuLink, NavigationMenuList } from "@/components/ui/navigation-menu";
import { LANDING_NAV_ITEMS } from "@/constants/landing";

export function PublicHeader() {
  const reducedMotion = useReducedMotion();

  return (
    <motion.header
      className="site-header page-container landing-header"
      initial={{ transform: "translateY(-100%)" }}
      animate={{ transform: "translateY(0%)" }}
      transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="surface-inverted landing-header-inner">
        <Link aria-label="Página inicial" className="landing-brand" href="/"><BrandMark /></Link>
        <NavigationMenu aria-label="Navegação pública" viewport={false}>
          <NavigationMenuList>
            {LANDING_NAV_ITEMS.map(({ href, label }) => <NavigationMenuItem key={href}><NavigationMenuLink asChild variant="public"><Link href={href}>{label}</Link></NavigationMenuLink></NavigationMenuItem>)}
          </NavigationMenuList>
        </NavigationMenu>
        <Button asChild variant="link-primary" size="inline"><Link href="/auth">Entrar <ArrowUpRight data-icon="inline-end" aria-hidden="true" /></Link></Button>
      </div>
    </motion.header>
  );
}

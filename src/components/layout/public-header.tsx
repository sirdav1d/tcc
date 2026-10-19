"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { BrandMark } from "@/components/brand/brand-mark";
import { LANDING_NAV_ITEMS } from "@/constants/landing";

export function PublicHeader() {
  const reducedMotion = useReducedMotion();

  return (
    <motion.header
      className="site-header page-container landing-header"
      initial={{ transform: "translateY(-100%)" }}
      animate={{ transform: "translateY(0)" }}
      transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="landing-header-inner">
        <Link aria-label="Página inicial" className="landing-brand" href="/"><BrandMark /></Link>
        <nav aria-label="Navegação pública">
          {LANDING_NAV_ITEMS.map(({ href, label }) => <Link href={href} key={href}>{label}</Link>)}
        </nav>
        <Link className="landing-signin" href="/auth">Entrar <ArrowUpRight aria-hidden="true" /></Link>
      </div>
    </motion.header>
  );
}

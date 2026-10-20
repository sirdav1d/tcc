import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-shell-form-column">
        <Link aria-label="Página inicial" className="auth-shell-brand" href="/">
          <BrandMark size="lg" />
        </Link>
        <main className="auth-shell-content">
          <div className="auth-shell-form">{children}</div>
        </main>
      </div>
      <aside className="auth-shell-visual" aria-label="Treinamento da equipe">
        <Image alt="" className="auth-shell-photo" fill loading="eager" sizes="(min-width: 1024px) 50vw, 0px" src="/auth/training.webp" />
        <ul className="auth-shell-benefits">
          <li><CircleCheck aria-hidden="true" /><span>Prepare sua equipe para conversas reais</span></li>
          <li><CircleCheck aria-hidden="true" /><span>Identifique o que cada vendedor precisa reforçar</span></li>
          <li><CircleCheck aria-hidden="true" /><span>Acompanhe a evolução do time</span></li>
        </ul>
      </aside>
    </div>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function MockFrame({ title, children, className, actions }: { title: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <div className={cn("landing-mock", className)}>
      <div className="landing-mock-header"><p>{title}</p>{actions}</div>
      {children}
    </div>
  );
}

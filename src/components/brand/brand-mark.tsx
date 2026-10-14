import { ArrowUpRight } from "lucide-react";
import { BRAND_CONTENT } from "@/constants/brand";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-heading text-sm font-semibold tracking-tight sm:text-lg">
      <ArrowUpRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground sm:size-6" />
      {compact ? null : <span>{BRAND_CONTENT.name || BRAND_CONTENT.descriptor}</span>}
    </span>
  );
}

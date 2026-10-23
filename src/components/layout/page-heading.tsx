import type { ReactNode } from "react";
import { AnimatedPageTitle } from "@/components/layout/animated-page-title";

type PageHeadingProps = {
  title: string;
  titleAccessory?: ReactNode;
  description?: string;
  actions?: ReactNode;
};

export function PageHeading({
  title,
  titleAccessory,
  description,
  actions,
}: PageHeadingProps) {
  return (
    <header className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 max-w-2xl flex-col gap-2">
        <div className="flex items-center gap-2.5">
          <h1 aria-label={title} className="font-heading text-[32px] leading-[1.2] font-semibold"><AnimatedPageTitle title={title} /></h1>
          {titleAccessory}
        </div>
        {description ? (
          <p className="text-sm leading-6 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

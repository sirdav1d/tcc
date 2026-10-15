import type { ReactNode } from "react";
import { PublicHeader } from "@/components/layout/public-header";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="header-offset [--header-height:112px] lg:[--header-height:80px]">
      <PublicHeader />
      {children}
    </div>
  );
}

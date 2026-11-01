"use client";

import { createPortal } from "react-dom";
import { BrandLoader } from "@/components/brand/brand-loader";

// Portaled to the body so no transformed ancestor can trap the fixed overlay.
export function BrandLoadingOverlay({ label }: { label: string }) {
  return createPortal(<div className="brand-loader-enter fixed inset-0 z-50 grid place-items-center bg-background/70 backdrop-blur-md"><BrandLoader label={label} /></div>, document.body);
}

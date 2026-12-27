"use client";

import type { CSSProperties } from "react";
import { BRAND_LOADER_CYCLE_MS, BRAND_SYMBOL_STROKES } from "@/constants/brand";
import { useLoaderClock } from "@/hooks/use-loader-cycle";

const CYCLE = { "--brand-loader-cycle": `${BRAND_LOADER_CYCLE_MS}ms` } as CSSProperties;

// The dot crosses the "n" stroke, hops to the "u" stroke and settles where it rests in the logo. Each stroke has a dot of its own, and
// globals.css shows one at a time. CSS and not SVG animation: Chrome only starts the latter when the page has loaded, and the dot stood still.
export function BrandLoader({ label }: { label: string }) {
  useLoaderClock();
  return <div role="status" aria-label={label} className="flex items-center justify-center">
    <svg viewBox="0 0 64 64" className="size-16 text-foreground" style={CYCLE} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="8">
        {BRAND_SYMBOL_STROKES.map((stroke) => <path d={stroke} key={stroke} />)}
      </g>
      <circle className="brand-loader-rest fill-primary" cx="56" cy="24" r="4" />
      {BRAND_SYMBOL_STROKES.map((stroke) => <circle key={stroke} className="brand-loader-travel fill-primary" r="4" style={{ offsetPath: `path("${stroke}")` }} />)}
    </svg>
  </div>;
}

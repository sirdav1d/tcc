import { BRAND_SYMBOL_STROKES } from "@/constants/brand";

// The dot crosses the "n" stroke, hops to the "u" stroke and settles where it rests in the logo.
// Both strokes have the same length, so each takes half of the path distance.
const TRAVEL = { duration: "1.8s", keyPoints: "0;0.5;1;1", keyTimes: "0;0.4;0.8;1", keySplines: "0.77 0 0.175 1;0.77 0 0.175 1;0 0 1 1" };
const FADE = { values: "0;1;1;0.25;1;1;0", keyTimes: "0;0.06;0.37;0.4;0.43;0.9;1" };

export function BrandLoader({ label }: { label: string }) {
  return <div role="status" aria-label={label} className="flex items-center justify-center">
    <svg viewBox="0 0 64 64" className="size-16 text-foreground" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="8">
        {BRAND_SYMBOL_STROKES.map((stroke) => <path d={stroke} key={stroke} />)}
      </g>
      <circle className="brand-loader-rest fill-primary" cx="56" cy="24" r="4" />
      <circle className="brand-loader-travel fill-primary" r="4">
        <animateMotion dur={TRAVEL.duration} repeatCount="indefinite" path={BRAND_SYMBOL_STROKES.join("")} calcMode="spline" keyPoints={TRAVEL.keyPoints} keyTimes={TRAVEL.keyTimes} keySplines={TRAVEL.keySplines} />
        <animate attributeName="opacity" dur={TRAVEL.duration} repeatCount="indefinite" values={FADE.values} keyTimes={FADE.keyTimes} />
      </circle>
    </svg>
  </div>;
}

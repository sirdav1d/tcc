import type { IcpCriteria, IcpSegment } from "@/types/domain";

export function describeIcpSegments(segments: IcpSegment[]): string {
  if (segments.length > 1) return "empresas e consumidores finais";
  return segments[0] === "B2C" ? "consumidores finais (B2C)" : "empresas (B2B)";
}

export function formatIcpCriteria(criteria: IcpCriteria): string {
  return [
    `Segmentos: ${describeIcpSegments(criteria.segments)}`,
    criteria.size && `Porte mínimo: ${criteria.size.minimum} ${criteria.size.label}`,
    criteria.redFlags.length > 0 && `Red flags: ${criteria.redFlags.join("; ")}`,
  ].filter(Boolean).join(" · ");
}

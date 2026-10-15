import type { AnalyticsSources, AnalyticsSourceRows, TamExportRow, TamSourceRow } from "@/types/analytics";
export type AcademicExportSources = AnalyticsSourceRows & { tamResponses: TamSourceRow[] };
export type AcademicExportSource = keyof AcademicExportSources;
export type AcademicExportItem = { [K in AcademicExportSource]: { ordinal: number; source: K; data: AcademicExportSources[K][number] } }[AcademicExportSource];
export type AcademicExportTotals = Record<AcademicExportSource, number> & { rows: number; tokens: number };
export type AcademicExportSnapshot = { exportId: string; snapshotAt: string; schemaVersion: string; totals: AcademicExportTotals };
export type AcademicExportPage = { items: AcademicExportItem[]; nextCursor: number | null };
export type AcademicEvidenceExport = AnalyticsSources & {
  tenantId: string; generatedAt: string; tamResponses: TamExportRow[];
  schemaVersion?: string; snapshotAt?: string; totals?: AcademicExportTotals;
};

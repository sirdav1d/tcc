import { mapAnalyticsSourceRows, mapTamSourceRows } from "@/helpers/analytics/source-rows";
import type { AcademicEvidenceExport, AcademicExportItem, AcademicExportSnapshot, AcademicExportSources } from "@/types/academic-export";
export function assembleAcademicEvidence(tenantId: string, snapshot: AcademicExportSnapshot, items: AcademicExportItem[]): AcademicEvidenceExport {
  const rows: AcademicExportSources = { telemetry: [], aiUsage: [], sessions: [], journeys: [], tamResponses: [] };
  for (const item of items) appendItem(rows, item);
  for (const source of Object.keys(rows) as Array<keyof AcademicExportSources>) {
    if (rows[source].length !== snapshot.totals[source]) throw new Error("Incomplete academic export");
  }
  const tokens = rows.aiUsage.reduce((sum, row) => sum + row.prompt_tokens + row.completion_tokens, 0);
  if (items.length !== snapshot.totals.rows || tokens !== snapshot.totals.tokens) throw new Error("Incomplete academic export");
  return { tenantId, generatedAt: snapshot.snapshotAt, snapshotAt: snapshot.snapshotAt, schemaVersion: snapshot.schemaVersion,
    totals: snapshot.totals, ...mapAnalyticsSourceRows(rows), tamResponses: mapTamSourceRows(rows.tamResponses) };
}
function appendItem(rows: AcademicExportSources, item: AcademicExportItem) {
  switch (item.source) {
    case "telemetry": rows.telemetry.push(item.data); break;
    case "aiUsage": rows.aiUsage.push(item.data); break;
    case "sessions": rows.sessions.push(item.data); break;
    case "journeys": rows.journeys.push(item.data); break;
    case "tamResponses": rows.tamResponses.push(item.data); break;
    default: throw new Error("Invalid academic export source");
  }
}

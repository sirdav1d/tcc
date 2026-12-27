"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCrmFieldLabel } from "@/helpers/game/crm";
import type { ArchivedCrmDraft } from "@/types/simulation-ui";

export function SimulationCrmDraftArchive({ drafts }: { drafts: ArchivedCrmDraft[] }) {
  if (!drafts.length) return null;
  return <Card className="mt-4 [overflow-wrap:anywhere]" role="region" aria-label="Rascunhos de CRM preservados">
    <CardHeader><CardTitle><h2>Rascunhos de CRM preservados</h2></CardTitle><CardDescription>Estas edições não foram salvas, porque o CRM já não aceitava alterações. Você pode consultá-las enquanto continua nesta página.</CardDescription></CardHeader>
    <CardContent className="grid gap-4">
    {drafts.map((draft) => <dl key={draft.sessionId}>{Object.entries(draft.fields).map(([field, value]) =>
      <div key={field}><dt>{getCrmFieldLabel(field, 5)}</dt><dd>{value}</dd></div>)}</dl>)}
    </CardContent>
  </Card>;
}

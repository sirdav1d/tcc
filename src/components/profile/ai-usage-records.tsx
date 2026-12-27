import Link from "next/link";
import { COMPANY_CONTEXT_LABEL } from "@/constants/tenant-config";
import { AiUsageEmpty } from "@/components/profile/ai-usage-empty";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  formatAiUsageDateTime,
  formatAiUsageNumber,
  formatAiUsageUsd,
} from "@/helpers/ai/usage-presentation";
import type { AiActivity, PersonalAiUsageRecord, PersonalAiUsageReport } from "@/types/ai-usage";

export function AiUsageRecords({ report }: { report: PersonalAiUsageReport }) {
  const totalPages = Math.max(1, Math.ceil(report.totalRecords / report.pageSize));
  return (
    <Card>
      <CardHeader>
        <CardTitle><h3>Registros de uso</h3></CardTitle>
        <CardDescription>Chamadas de IA confirmadas, da mais recente para a mais antiga.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {report.records.length > 0 ? <UsageTable records={report.records} /> : <AiUsageEmpty />}
        <nav aria-label="Paginação dos registros" className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Página {report.page} de {totalPages}</p>
          <div className="flex gap-2">
            {report.page > 1 ? <Button asChild variant="outline"><Link aria-label="Página anterior" href={`/perfil?page=${report.page - 1}`}>Anterior</Link></Button> : null}
            {report.page < totalPages ? <Button asChild variant="outline"><Link aria-label="Próxima página" href={`/perfil?page=${report.page + 1}`}>Próxima</Link></Button> : null}
          </div>
        </nav>
      </CardContent>
    </Card>
  );
}

function UsageTable({ records }: { records: PersonalAiUsageRecord[] }) {
  return (
    <Table>
      <TableCaption>Uso confirmado neste período.</TableCaption>
      <TableHeader><TableRow>
        <TableHead>Data</TableHead><TableHead>Atividade</TableHead><TableHead>Modelo</TableHead>
        <TableHead className="text-right">Entrada</TableHead><TableHead className="text-right">Saída</TableHead>
        <TableHead className="text-right">Total</TableHead><TableHead className="text-right">Custo</TableHead><TableHead className="text-right">Primeira resposta</TableHead>
      </TableRow></TableHeader>
      <TableBody>{records.map((record) => <TableRow key={record.id}>
        <TableCell className="whitespace-nowrap">{formatAiUsageDateTime(record.createdAt)}</TableCell>
        <TableCell>{activityLabels[record.activity]}</TableCell><TableCell>{record.model}</TableCell>
        <TableCell className="text-right tabular-nums">{formatAiUsageNumber(record.promptTokens)}</TableCell>
        <TableCell className="text-right tabular-nums">{formatAiUsageNumber(record.completionTokens)}</TableCell>
        <TableCell className="text-right font-medium tabular-nums">{formatAiUsageNumber(record.totalTokens)}</TableCell>
        <TableCell className="text-right tabular-nums">{record.estimatedCostUsd === null ? "Aguardando" : formatAiUsageUsd(record.estimatedCostUsd)}</TableCell>
        <TableCell className="text-right tabular-nums">{record.ttfbMs === null ? "Sem medição" : `${formatAiUsageNumber(record.ttfbMs)} ms`}</TableCell>
      </TableRow>)}</TableBody>
    </Table>
  );
}

const activityLabels: Record<AiActivity | "historical", string> = {
  simulation: "Simulação",
  "level-zero-examples": "Exemplos do Nível 0",
  "level-two-material": "Material do Nível 2",
  "level-three-material": "Material do Nível 3",
  "tenant-configuration": COMPANY_CONTEXT_LABEL,
  historical: "Histórico",
};

import { AiUsageEmpty } from "@/components/profile/ai-usage-empty";
import { AiUsageChart } from "@/components/profile/ai-usage-chart";
import { AiUsageRecords } from "@/components/profile/ai-usage-records";
import { ProfileTokenLimitForm } from "@/components/profile/profile-token-limit-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatAiUsageCost,
  formatAiUsageDateTime,
  formatAiUsageNumber,
} from "@/helpers/ai/usage-presentation";
import type { PersonalAiUsageReport } from "@/types/ai-usage";

export function PersonalAiUsage({ demoMode, report, reportError }: {
  demoMode: boolean;
  report: PersonalAiUsageReport | null;
  reportError: string | null;
}) {
  if (!report) {
    return (
      <section aria-labelledby="ai-usage-title">
        <SectionHeading />
        <Alert className="mt-4" variant="destructive">
          <AlertTitle>Consumo indisponível</AlertTitle>
          <AlertDescription>{reportError ?? "Não foi possível confirmar os dados de uso."} Tente novamente ou procure o suporte.</AlertDescription>
        </Alert>
      </section>
    );
  }

  return (
    <section aria-labelledby="ai-usage-title" className="grid gap-4">
      <SectionHeading />
      <UsageSummary report={report} />
      <UsageNotices report={report} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.6fr)]">
        <UsageChartPanel report={report} />
        <ProfileTokenLimitForm demoMode={demoMode} report={report} />
      </div>
      <AiUsageRecords report={report} />
    </section>
  );
}

function SectionHeading() {
  return (
    <div>
      <h2 className="text-base font-semibold" id="ai-usage-title">Uso de IA</h2>
      <p className="mt-1 text-sm text-muted-foreground">Tokens são unidades de texto que a IA recebe e produz.</p>
    </div>
  );
}

function UsageSummary({ report }: { report: PersonalAiUsageReport }) {
  return (
    <Card>
      <CardContent className="grid gap-5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)] sm:items-center">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Tokens utilizados no mês</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight">{formatAiUsageNumber(report.totalTokens)}</p>
        </div>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-5">
          <Metric label="Limite" value={report.monthlyTokenLimit === null ? "Sem limite definido" : formatAiUsageNumber(report.monthlyTokenLimit)} />
          <Metric label="Saldo" value={report.remainingTokens === null ? "Não se aplica" : formatAiUsageNumber(report.remainingTokens)} />
          <Metric label="Custo estimado" value={formatAiUsageCost(report)} />
          <Metric label="Primeira resposta em até" value={report.ttfbP95Ms === null ? "Sem medição confirmada" : `${formatAiUsageNumber(report.ttfbP95Ms)} ms em 95% das operações`} />
          <Metric label="Renovação" value={formatAiUsageDateTime(report.period.renewsAt)} />
        </dl>
      </CardContent>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-0.5 font-medium text-foreground">{value}</dd></div>;
}

function UsageNotices({ report }: { report: PersonalAiUsageReport }) {
  if (report.pendingAttempts === 0 && report.activeAttempts === 0) return null;
  return (
    <Alert>
      <AlertTitle>Acompanhamento do consumo</AlertTitle>
      <AlertDescription role="status">
        {report.activeAttempts > 0 ? `${formatAiUsageNumber(report.activeAttempts)} operação ativa. O consumo final pode ultrapassar o limite atual. ` : null}
        {report.pendingAttempts > 0 ? `${formatAiUsageNumber(report.pendingAttempts)} registro de consumo aguarda confirmação. Isso não significa limite esgotado. Procure o suporte ou o administrador se a pendência continuar.` : null}
      </AlertDescription>
    </Alert>
  );
}

function UsageChartPanel({ report }: { report: PersonalAiUsageReport }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle><h3>Consumo diário</h3></CardTitle>
        <CardDescription>Distribuição dos tokens confirmados neste mês.</CardDescription>
      </CardHeader>
      <CardContent>
        {report.daily.length > 0 ? <AiUsageChart data={report.daily} /> : <AiUsageEmpty />}
      </CardContent>
    </Card>
  );
}

import Link from "next/link";
import { formatAiUsageDateTime, formatAiUsageNumber } from "@/helpers/ai/usage-presentation";
import type { AiUsageErrorPayload } from "@/types/ai-usage";

export function AiQuotaDetails({ usage }: { usage: AiUsageErrorPayload }) {
  return (
    <div className="mt-2 space-y-2">
      <dl aria-label="Detalhes do consumo de IA" className="grid gap-1 text-xs sm:grid-cols-3">
        <QuotaDetail label="Consumo no mês" testId="ai-quota-used" value={formatCount(usage.used)} />
        <QuotaDetail label="Limite configurado" testId="ai-quota-limit" value={formatCount(usage.limit)} />
        <QuotaDetail label="Renovação" testId="ai-quota-renews-at" value={formatRenewal(usage.renewsAt)} />
      </dl>
      <Link className="inline-block underline" href={usage.href}>Ver meu consumo no Perfil</Link>
    </div>
  );
}

function QuotaDetail({ label, testId, value }: { label: string; testId: string; value: string }) {
  return (
    <div>
      <dt className="font-medium">{label}</dt>
      <dd data-testid={testId}>{value}</dd>
    </div>
  );
}

function formatCount(value: number | null) {
  return value === null ? "Não confirmado" : formatAiUsageNumber(value);
}

function formatRenewal(value: string | null) {
  return value === null ? "Não confirmado" : formatAiUsageDateTime(value);
}

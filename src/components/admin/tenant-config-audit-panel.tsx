import { Clock3 } from "lucide-react";
import type { TenantConfigAuditEntry } from "@/types/domain";

export function TenantConfigAuditPanel({
  entries,
}: {
  entries: TenantConfigAuditEntry[];
}) {
  return (
    <section className="mt-6 rounded-lg border bg-card p-5">
      <div className="mb-4 flex items-center gap-2">
        <Clock3 className="size-5 text-muted-foreground" />
        <h2 className="font-semibold">Histórico de configuração</h2>
      </div>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma alteração registrada para este tenant.
        </p>
      ) : (
        <ol className="grid gap-3">
          {entries.map((entry) => (
            <li className="rounded-md border bg-background p-4" key={entry.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{formatDateTime(entry.createdAt)}</p>
                <p className="text-xs text-muted-foreground">
                  {entry.userId ? `Actor ${entry.userId.slice(0, 8)}` : "Sistema"}
                </p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {entry.changedFields.map((field) => (
                  <span
                    className="rounded-md border bg-card px-2 py-1 text-xs text-muted-foreground"
                    key={field}
                  >
                    {field}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

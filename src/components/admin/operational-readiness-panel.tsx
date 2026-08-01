import { AlertTriangle, CheckCircle2, CircleAlert } from "lucide-react";
import {
  getOperationalReadiness,
  type ReadinessCheck,
  type ReadinessStatus,
} from "@/lib/ops/readiness";

const statusCopy: Record<ReadinessStatus, { label: string; className: string }> = {
  ready: {
    label: "Pronto",
    className: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
  },
  warning: {
    label: "Atenção",
    className: "border-yellow-500/25 bg-yellow-500/10 text-yellow-300",
  },
  blocked: {
    label: "Bloqueado",
    className: "border-destructive/25 bg-destructive/10 text-destructive",
  },
};

export function OperationalReadinessPanel() {
  const readiness = getOperationalReadiness();

  return (
    <section className="mt-6 rounded-lg border bg-card p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Readiness operacional</p>
          <h2 className="font-semibold">Integrações necessárias para produção</h2>
        </div>
        <StatusPill status={readiness.status} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {readiness.checks.map((check) => (
          <ReadinessItem check={check} key={check.id} />
        ))}
      </div>
    </section>
  );
}

function ReadinessItem({ check }: { check: ReadinessCheck }) {
  return (
    <div className="rounded-md border bg-background p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <StatusIcon status={check.status} />
          <p className="font-medium">{check.title}</p>
        </div>
        <StatusPill status={check.status} />
      </div>

      <p className="text-sm text-muted-foreground">{check.summary}</p>

      {check.missingEnv.length > 0 ? (
        <div className="mt-3 rounded-md border border-dashed p-3">
          <p className="text-xs font-medium uppercase text-muted-foreground">
            Variáveis pendentes
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {check.missingEnv.map((name) => (
              <span className="rounded border bg-muted px-2 py-1 text-xs" key={name}>
                {name}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatusIcon({ status }: { status: ReadinessStatus }) {
  if (status === "ready") return <CheckCircle2 className="size-5 text-emerald-300" />;
  if (status === "warning") return <AlertTriangle className="size-5 text-yellow-300" />;
  return <CircleAlert className="size-5 text-destructive" />;
}

function StatusPill({ status }: { status: ReadinessStatus }) {
  const copy = statusCopy[status];

  return (
    <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${copy.className}`}>
      {copy.label}
    </span>
  );
}

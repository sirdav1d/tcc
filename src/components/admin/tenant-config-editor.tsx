"use client";

import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { splitTenantConfigLines } from "@/helpers/tenant-config/format";
import type { TenantConfig } from "@/types/domain";

type TenantConfigEditorProps = {
  config: TenantConfig;
  isPending: boolean;
  onChange: (config: TenantConfig) => void;
  onSave: () => void;
  status: string;
};

export function TenantConfigEditor({
  config,
  isPending,
  onChange,
  onSave,
  status,
}: TenantConfigEditorProps) {
  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Contexto comercial do tenant</h2>
          <p className="text-sm text-muted-foreground">{status}</p>
        </div>
        <Button disabled={isPending} onClick={onSave} type="button">
          <Save className="size-4" />
          Salvar
        </Button>
      </div>
      <div className="grid gap-4">
        <TextField
          label="Framework de vendas"
          onChange={(value) => onChange({ ...config, salesFramework: value })}
          value={config.salesFramework}
        />
        <TextArea
          label="ICP"
          onChange={(value) => onChange({ ...config, idealCustomerProfile: value })}
          value={config.idealCustomerProfile}
        />
        <TextArea
          label="Dores do produto"
          onChange={(value) => onChange({ ...config, productPainPoints: splitTenantConfigLines(value) })}
          value={config.productPainPoints.join("\n")}
        />
        <TextArea
          label="Objeções comuns"
          onChange={(value) => onChange({ ...config, commonObjections: splitTenantConfigLines(value) })}
          value={config.commonObjections.join("\n")}
        />
        <TextField
          label="Ticket médio"
          onChange={(value) => onChange({ ...config, averageTicket: Number(value) || 0 })}
          type="number"
          value={String(config.averageTicket)}
        />
        <TextField
          label="Mercado"
          onChange={(value) => onChange({ ...config, market: value })}
          value={config.market}
        />
        <TextArea
          label="Critérios de decisão"
          onChange={(value) => onChange({ ...config, decisionCriteria: splitTenantConfigLines(value) })}
          value={config.decisionCriteria.join("\n")}
        />
      </div>
    </section>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <input
        className="h-10 rounded-md border bg-background px-3 text-sm outline-none ring-ring/40 focus:ring-2"
        onChange={(event) => onChange(event.target.value)}
        type={type}
        value={value}
      />
    </label>
  );
}

function TextArea({ label, value, onChange }: Omit<Parameters<typeof TextField>[0], "type">) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <textarea
        className="min-h-24 rounded-md border bg-background p-3 text-sm outline-none ring-ring/40 focus:ring-2"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
    </label>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Save, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TenantConfig } from "@/types/domain";

export function TenantConfigForm({ initialConfig }: { initialConfig: TenantConfig }) {
  const router = useRouter();
  const [config, setConfig] = useState(initialConfig);
  const [brief, setBrief] = useState("");
  const [status, setStatus] = useState("Pronto para revisar o método");
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function extractConfig() {
    setIsExtracting(true);
    setStatus("Extraindo e salvando configuração...");

    try {
      const response = await fetch("/api/onboarding/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: brief, persist: true }),
      });
      const data = await response.json();

      if (!response.ok) {
        setStatus(data.error ?? "Falha na extração");
        return;
      }

      setConfig((current) => ({ ...current, ...data.config }));
      setStatus(
        data.persistence?.mode === "demo"
          ? "Configuração extraída em modo demo"
          : "Configuração extraída e salva no tenant"
      );
      router.refresh();
    } finally {
      setIsExtracting(false);
    }
  }

  async function saveConfig() {
    setIsSaving(true);
    setStatus("Salvando configuração...");

    try {
      const response = await fetch("/api/admin/tenant-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await response.json().catch(() => null);

      if (response.ok) {
        setStatus("Configuração salva");
        router.refresh();
      } else {
        setStatus(formatConfigError(data));
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
      <section className="rounded-lg border bg-card p-5">
        <div className="mb-4 flex items-center gap-2">
          <Bot className="size-5 text-primary" />
          <div>
            <h2 className="font-semibold">Onboarding expresso</h2>
            <p className="text-sm text-muted-foreground">
              Descreva a operação comercial para estruturar o treino.
            </p>
          </div>
        </div>
        <textarea
          className="min-h-44 w-full rounded-md border bg-background p-3 text-sm outline-none ring-ring/40 focus:ring-2"
          onChange={(event) => setBrief(event.target.value)}
          placeholder="Descreva o que a empresa vende, para quem vende, ticket médio, objeções e processo comercial."
          value={brief}
        />
        <Button
          className="mt-3 w-full justify-between"
          disabled={isExtracting || brief.trim().length < 20}
          onClick={extractConfig}
          type="button"
        >
          Gerar e salvar configuração
          <WandSparkles className="size-4" />
        </Button>
      </section>

      <section className="rounded-lg border bg-card p-5">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Contexto comercial do tenant</h2>
            <p className="text-sm text-muted-foreground">{status}</p>
          </div>
          <Button disabled={isSaving || isExtracting} onClick={saveConfig} type="button">
            <Save className="size-4" />
            Salvar
          </Button>
        </div>

        <div className="grid gap-4">
          <TextField
            label="Framework de vendas"
            onChange={(value) => setConfig((current) => ({ ...current, salesFramework: value }))}
            value={config.salesFramework}
          />
          <TextArea
            label="ICP"
            onChange={(value) =>
              setConfig((current) => ({ ...current, idealCustomerProfile: value }))
            }
            value={config.idealCustomerProfile}
          />
          <TextArea
            label="Dores do produto"
            onChange={(value) =>
              setConfig((current) => ({
                ...current,
                productPainPoints: splitLines(value),
              }))
            }
            value={config.productPainPoints.join("\n")}
          />
          <TextArea
            label="Objeções comuns"
            onChange={(value) =>
              setConfig((current) => ({
                ...current,
                commonObjections: splitLines(value),
              }))
            }
            value={config.commonObjections.join("\n")}
          />
          <TextField
            label="Ticket médio"
            onChange={(value) =>
              setConfig((current) => ({
                ...current,
                averageTicket: Number(value) || 0,
              }))
            }
            type="number"
            value={String(config.averageTicket)}
          />
          <TextField
            label="Mercado"
            onChange={(value) => setConfig((current) => ({ ...current, market: value }))}
            value={config.market}
          />
          <TextArea
            label="Critérios de decisão"
            onChange={(value) =>
              setConfig((current) => ({
                ...current,
                decisionCriteria: splitLines(value),
              }))
            }
            value={config.decisionCriteria.join("\n")}
          />
        </div>
      </section>
    </div>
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

function TextArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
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

function splitLines(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

const tenantConfigFieldLabels: Record<string, string> = {
  salesFramework: "Framework de vendas",
  idealCustomerProfile: "ICP",
  productPainPoints: "Dores do produto",
  commonObjections: "Objeções comuns",
  averageTicket: "Ticket médio",
  market: "Mercado",
  decisionCriteria: "Critérios de decisão",
};

function formatConfigError(data: unknown) {
  if (isRecord(data) && isRecord(data.issues)) {
    const fieldErrors = data.issues.fieldErrors;
    if (isRecord(fieldErrors)) {
      const fields = Object.keys(fieldErrors)
        .map((field) => tenantConfigFieldLabels[field] ?? field)
        .join(", ");

      if (fields) {
        return `Revise: ${fields}`;
      }
    }
  }

  return isRecord(data) && typeof data.error === "string"
    ? data.error
    : "Falha ao salvar";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

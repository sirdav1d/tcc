"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { extractTenantConfigAction } from "@/actions/onboarding";
import { saveTenantConfigAction } from "@/actions/tenant-config";
import { Bot, WandSparkles } from "lucide-react";
import { TenantConfigEditor } from "@/components/admin/tenant-config-editor";
import { Button } from "@/components/ui/button";
import {
  formatTenantConfigError,
  getTenantConfigExtractionStatus,
} from "@/helpers/tenant-config/format";
import type { TenantConfig } from "@/types/domain";

export function TenantConfigForm({ initialConfig }: { initialConfig: TenantConfig }) {
  const router = useRouter();
  const [config, setConfig] = useState(initialConfig);
  const [brief, setBrief] = useState("");
  const [status, setStatus] = useState("Pronto para revisar o método");
  const [isPending, startTransition] = useTransition();

  async function extractConfig() {
    setStatus("Extraindo e salvando configuração...");
    startTransition(async () => {
      const result = await extractTenantConfigAction({ description: brief, persist: true });

      if (!result.ok) {
        setStatus(formatTenantConfigError(result));
        return;
      }

      setConfig((current) => ({ ...current, ...result.config }));
      setStatus(
        getTenantConfigExtractionStatus(result.persistence.mode)
      );
      router.refresh();
    });
  }

  async function saveConfig() {
    setStatus("Salvando configuração...");
    startTransition(async () => {
      const result = await saveTenantConfigAction(config);

      if (result.ok) {
        setStatus("Configuração salva");
        router.refresh();
      } else {
        setStatus(formatTenantConfigError(result));
      }
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
      <section className="rounded-lg border bg-card p-5">
        <div className="mb-4 flex items-center gap-2">
          <Bot className="size-5 text-muted-foreground" />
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
          disabled={isPending || brief.trim().length < 20}
          onClick={extractConfig}
          type="button"
        >
          Gerar e salvar configuração
          <WandSparkles className="size-4" />
        </Button>
      </section>

      <TenantConfigEditor
        config={config}
        isPending={isPending}
        onChange={setConfig}
        onSave={saveConfig}
        status={status}
      />
    </div>
  );
}

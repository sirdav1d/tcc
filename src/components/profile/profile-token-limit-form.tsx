"use client";

import { useState, useTransition, type FormEvent } from "react";
import { updateProfileTokenLimitAction } from "@/actions/profile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AI_TOKEN_LIMIT_MAX } from "@/constants/ai-usage";
import type { PersonalAiUsageReport } from "@/types/ai-usage";

export function ProfileTokenLimitForm({ demoMode, report }: {
  demoMode: boolean;
  report: PersonalAiUsageReport;
}) {
  const [status, setStatus] = useState<{ message: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rawValue = String(new FormData(event.currentTarget).get("monthlyTokenLimit") ?? "").trim();
    const monthlyTokenLimit = rawValue === "" ? null : Number(rawValue);
    setStatus(null);
    startTransition(async () => {
      const result = await updateProfileTokenLimitAction({ monthlyTokenLimit });
      setStatus(result.ok
        ? {
            message: demoMode
              ? "Alteração demonstrativa, não foi salva."
              : "Limite salvo sem alterar o consumo registrado.",
            error: false,
          }
        : { message: result.error, error: true });
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle><h3>Limite mensal</h3></CardTitle>
        <CardDescription>Deixe vazio para continuar sem limite. Zero bloqueia novas chamadas de IA. Uma operação já iniciada pode terminar acima do teto; o limite vale para a próxima chamada.</CardDescription>
      </CardHeader>
      <CardContent>
        <form aria-label="Limite mensal" className="grid gap-3" onSubmit={submit}>
          <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
            Limite mensal de tokens
            <Input defaultValue={report.monthlyTokenLimit ?? ""} max={AI_TOKEN_LIMIT_MAX} min={0} name="monthlyTokenLimit" step={1} type="number" />
          </label>
          {status ? <p className={status.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"} role={status.error ? "alert" : "status"}>{status.message}</p> : null}
          <Button className="justify-self-start" disabled={pending} type="submit">{pending ? "Salvando" : "Salvar limite"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

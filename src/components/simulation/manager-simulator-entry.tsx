"use client";

import Image from "next/image";
import { useId } from "react";
import { ArrowRight } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { SIMULATOR_MODULES } from "@/constants/simulator-modules";
import type { GameLevelId } from "@/types/domain";
import type { SimulatorModuleDefinition } from "@/types/simulation-ui";

type CatalogProps = {
  pending: boolean;
  error: string | null;
  openingLevel: GameLevelId | null;
  onOpenModule: (level: GameLevelId, origin: HTMLElement) => void;
};

export function ManagerSimulatorEntry({ pending, error, openingLevel, onOpenModule }: CatalogProps) {
  return <section className="flex w-full min-w-0 flex-1 flex-col gap-5" aria-busy={pending}>
    <PageHeading title="Módulos do simulador" />
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    <div className="grid flex-1 auto-rows-fr gap-4 sm:grid-cols-2 xl:grid-cols-3" role="list" aria-label="Módulos de treino">
      {SIMULATOR_MODULES.map((module) => <ModuleCard key={module.levelId} module={module} pending={pending} opening={pending && openingLevel === module.levelId} onOpen={onOpenModule} />)}
    </div>
  </section>;
}

function ModuleCard({ module, pending, opening, onOpen }: {
  module: SimulatorModuleDefinition;
  pending: boolean;
  opening: boolean;
  onOpen: CatalogProps["onOpenModule"];
}) {
  const id = useId();
  return <Card variant="module" role="listitem" aria-busy={opening}>
    <CardContent className="relative min-h-32 flex-1"><Image src={module.illustration} fill alt="" aria-hidden="true" className="object-contain" sizes="(min-width: 1280px) 33vw, (min-width: 640px) 50vw, 100vw" /></CardContent>
    <CardHeader>
      <p className="text-[11px] leading-4.5 font-medium tracking-[0.6px] text-muted-foreground">NÍVEL {module.levelId}</p>
      <CardTitle><h2>{module.title}</h2></CardTitle>
      <CardDescription id={`${id}-description`}>{module.description}</CardDescription>
    </CardHeader>
    <CardFooter><span aria-hidden="true" className={buttonVariants({ size: "lg", className: "w-full [&_svg]:text-current" })}>Abrir módulo{opening ? <Spinner data-icon="inline-end" /> : <ArrowRight data-icon="inline-end" />}</span></CardFooter>
    <Button type="button" variant="plain" className="absolute inset-0 size-full rounded-lg" disabled={pending} aria-label={`Abrir módulo: ${module.title}`} aria-describedby={`${id}-description`} onClick={(event) => onOpen(module.levelId, event.currentTarget)} />
  </Card>;
}

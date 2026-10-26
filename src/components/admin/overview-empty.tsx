import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { OverviewSellerCreation } from "@/components/admin/create-seller-button";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { COMPANY_CONTEXT_PATH } from "@/constants/tenant-config";
import type { AnalyticsDateRange } from "@/types/analytics";

export function OverviewEmpty({ contextConfigured, range }: { contextConfigured: boolean; range: AnalyticsDateRange }) {
  return (
    <Empty variant="panel" className="[@media(max-height:700px)]:p-6">
      <EmptyHeader className="w-full">
        <EmptyMedia><Image src={contextConfigured ? "/illustrations/sellers-empty-clean.webp" : "/illustrations/simulator-setup.webp"} alt="" width={256} height={192} className="h-auto w-48 object-contain sm:w-64 [@media(max-height:700px)]:w-48" priority /></EmptyMedia>
        <EmptyTitle><h2>{contextConfigured ? "Agora, cadastre seus vendedores" : "Comece pelo contexto da empresa"}</h2></EmptyTitle>
        {!contextConfigured && <EmptyDescription>Defina produto, cliente ideal e objeções para orientar os treinos da equipe.</EmptyDescription>}
      </EmptyHeader>
      <EmptyContent>{contextConfigured ? <OverviewSellerCreation range={range} /> : <Button asChild className="h-auto min-h-11 max-w-full py-2 whitespace-normal"><Link href={COMPANY_CONTEXT_PATH}><span>Configurar contexto da empresa</span><ArrowRight data-icon="inline-end" /></Link></Button>}</EmptyContent>
    </Empty>
  );
}

import Image from "next/image";
import illustration from "../../../public/illustrations/seller-performance-empty.webp";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

export function SellerPerformanceEmpty() {
  return <Empty role="status" className="flex-none px-0 py-2">
    <EmptyHeader>
      <EmptyMedia className="mb-0"><Image src={illustration} alt="" width={144} height={144} sizes="144px" /></EmptyMedia>
      <EmptyTitle>Sem treinos neste período</EmptyTitle>
      <EmptyDescription>Os resultados aparecem aqui após os treinos.</EmptyDescription>
    </EmptyHeader>
  </Empty>;
}

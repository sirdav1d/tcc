import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

export function AiUsageEmpty() {
  return (
    <Empty className="min-h-40">
      <EmptyHeader>
        <EmptyTitle>Sem registros confirmados</EmptyTitle>
        <EmptyDescription>O uso aparecerá aqui depois que uma operação de IA for confirmada.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

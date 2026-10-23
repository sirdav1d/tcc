"use client";

import { useRef, useState, type ComponentProps } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { SellerDialogs } from "@/components/admin/seller-dialogs";
import { Button } from "@/components/ui/button";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { SellerDialogState } from "@/types/sellers";

export function CreateSellerButton(props: ComponentProps<typeof Button>) {
  return <Button data-create-seller {...props}>Cadastrar vendedor<Plus data-icon="inline-end" /></Button>;
}

export function OverviewSellerCreation({ range }: { range: AnalyticsDateRange }) {
  const [dialog, setDialog] = useState<SellerDialogState>(null);
  const focusTarget = useRef<HTMLButtonElement>(null);
  return <>
    <CreateSellerButton ref={focusTarget} onClick={() => setDialog({ type: "create" })} />
    <SellerDialogs state={dialog} sellers={[]} range={range} onChange={setDialog} onNotice={toast} focusTarget={focusTarget} />
  </>;
}

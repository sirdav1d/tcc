"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserRound } from "lucide-react";
import { updateProfileAvatarAction } from "@/actions/profile";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { PROFILE_AVATARS } from "@/constants/profile-avatars";
import { getProfileAvatar } from "@/helpers/profile-avatar";
import { useIsMobile } from "@/hooks/use-mobile";

export function ProfileAvatarForm({ avatarId, demoMode }: { avatarId?: string | null; demoMode: boolean }) {
  const [saved, setSaved] = useState(avatarId);
  const [selected, setSelected] = useState(avatarId ?? "");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const compact = useIsMobile(1024);
  const avatar = getProfileAvatar(saved);
  const changed = Boolean(selected && selected !== (saved ?? ""));
  function cancel() { setSelected(saved ?? ""); setError(null); setOpen(false); }
  function save() {
    if (!changed || pending) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await updateProfileAvatarAction({ avatarId: selected });
        if (!result.ok) { setError(result.error); return; }
        setSaved(selected);
        setOpen(false);
        if (!demoMode) router.refresh();
      } catch { setError("Não foi possível salvar seu avatar. Tente novamente."); }
    });
  }
  return <>
    <Card><CardHeader><CardTitle><h2>Avatar</h2></CardTitle><CardDescription>Escolha como você aparece na aplicação.</CardDescription></CardHeader><CardContent className="grid gap-5">
      <div className="flex items-center gap-5 lg:hidden">
        <Avatar className="size-20">{avatar && <AvatarImage src={avatar.src} alt="" />}<AvatarFallback><UserRound className="size-8" /></AvatarFallback></Avatar>
        <Button className="ml-auto" onClick={() => { setSelected(saved ?? ""); setError(null); setOpen(true); }}>Escolher avatar</Button>
      </div>
      {!compact && <div className="hidden min-w-0 gap-5 lg:grid">
        <AvatarOptions selected={selected} onSelect={setSelected} pending={pending} inline />
        <div className="flex items-center justify-end">
          <Button disabled={!changed || pending} onClick={save}>{pending && <Spinner data-icon="inline-start" />}Salvar avatar</Button>
        </div>
      </div>}
      {error && (!open || !compact) && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </CardContent></Card>
    <Dialog open={open && compact} onOpenChange={(next) => { if (!pending) setOpen(next); }}><DialogContent variant="management" onEscapeKeyDown={(event) => { if (pending) event.preventDefault(); }} onPointerDownOutside={(event) => { if (pending) event.preventDefault(); }}>
      <DialogHeader><DialogTitle>Escolher avatar</DialogTitle><DialogDescription>Selecione uma das dez opções para seu perfil.</DialogDescription></DialogHeader>
      <AvatarOptions selected={selected} onSelect={setSelected} pending={pending} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter><Button data-action="cancel" variant="outline" disabled={pending} onClick={cancel}>Cancelar</Button><Button disabled={!changed || pending} onClick={save}>{pending && <Spinner data-icon="inline-start" />}Salvar avatar</Button></DialogFooter>
    </DialogContent></Dialog>
  </>;
}

function AvatarOptions({ selected, onSelect, pending, inline = false }: { selected: string; onSelect: (value: string) => void; pending: boolean; inline?: boolean }) {
  return <RadioGroup aria-label="Avatares de perfil" value={selected} onValueChange={onSelect} disabled={pending} className={inline ? "flex min-w-0 items-center justify-between gap-3" : "grid-cols-5 gap-3"}>
    {PROFILE_AVATARS.map(({ id, label }) => <RadioGroupItem key={id} value={id} variant="avatar" aria-label={label} className={inline ? "h-auto w-20 min-w-0 shrink" : undefined}><Image src={`/illustrations/avatars/${id}.webp`} alt="" width={80} height={80} /></RadioGroupItem>)}
  </RadioGroup>;
}

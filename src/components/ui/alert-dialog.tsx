"use client";

import * as React from "react";
import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function AlertDialog(props: React.ComponentProps<typeof AlertDialogPrimitive.Root>) { return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />; }

function AlertDialogContent({ className, ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Content>) {
  return <AlertDialogPrimitive.Portal><AlertDialogPrimitive.Overlay className="brand-backdrop-motion fixed inset-0 z-50 bg-foreground/40" /><AlertDialogPrimitive.Content data-slot="alert-dialog-content" className={cn("brand-dialog-motion fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-6 overflow-y-auto rounded-lg border border-border/80 bg-popover p-6 text-sm text-popover-foreground shadow-lg outline-none sm:max-w-[480px] sm:p-8", className)} {...props} /></AlertDialogPrimitive.Portal>;
}
function AlertDialogHeader({ className, ...props }: React.ComponentProps<"div">) { return <div data-slot="alert-dialog-header" className={cn("flex flex-col items-start gap-3", className)} {...props} />; }
function AlertDialogFooter({ className, ...props }: React.ComponentProps<"div">) { return <div data-slot="alert-dialog-footer" className={cn("flex w-full flex-wrap items-center justify-end gap-3 [&>[data-action=cancel]]:mr-auto", className)} {...props} />; }
function AlertDialogMedia({ className, ...props }: React.ComponentProps<"div">) { return <div data-slot="alert-dialog-media" className={cn("mb-1 inline-flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive [&>svg]:size-5 [&>svg]:text-current", className)} {...props} />; }
function AlertDialogTitle({ className, ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Title>) { return <AlertDialogPrimitive.Title data-slot="alert-dialog-title" className={cn("font-heading text-2xl leading-tight font-semibold", className)} {...props} />; }
function AlertDialogDescription({ className, ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Description>) { return <AlertDialogPrimitive.Description data-slot="alert-dialog-description" className={cn("text-sm leading-relaxed text-muted-foreground", className)} {...props} />; }
function AlertDialogCancel({ className, ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Cancel>) { return <Button variant="outline" asChild><AlertDialogPrimitive.Cancel data-slot="alert-dialog-cancel" data-action="cancel" className={cn(className)} {...props} /></Button>; }

export { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle };

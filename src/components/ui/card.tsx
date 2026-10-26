import * as React from "react"

import { cn } from "@/lib/utils"

function Card({
  className,
  size = "default",
  tone = "default",
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "sm"; tone?: "default" | "inverse" | "muted"; variant?: "default" | "preview" | "overview" | "metric" | "context-conversation" | "context-summary" | "lesson" | "simulation-summary" | "arena" | "module" | "learning-card" }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      data-tone={tone}
      data-variant={variant}
      className={cn(
        "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-lg border border-border/80 bg-card py-(--card-spacing) text-sm text-card-foreground [--card-spacing:--spacing(6)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(4)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-lg *:[img:last-child]:rounded-b-lg",
        tone === "inverse" && "surface-inverted",
        tone === "muted" && "bg-background/90",
        variant === "learning-card" && "h-full gap-3 border-border bg-background p-5 text-left has-data-[slot=card-footer]:pb-5 group-hover:border-primary data-[flipped=true]:border-primary data-[flipped=true]:bg-primary/10 [&>[data-slot=card-header]]:gap-5 [&>[data-slot=card-header]]:p-0 [&_[data-slot=learning-letter]]:font-heading [&_[data-slot=learning-letter]]:text-5xl [&_[data-slot=learning-letter]]:leading-none [&_[data-slot=learning-letter]]:font-semibold [&_[data-slot=card-title]]:font-semibold [&_[data-slot=card-description]]:text-[13px] [&_[data-slot=card-description]]:leading-6 [&>[data-slot=card-content]]:p-0 [&>[data-slot=card-footer]]:mt-auto [&>[data-slot=card-footer]]:border-0 [&>[data-slot=card-footer]]:bg-transparent [&>[data-slot=card-footer]]:p-0 [&>[data-slot=card-footer]]:text-xs [&>[data-slot=card-footer]]:text-muted-foreground [&_svg]:size-4",
        variant === "module" && "relative gap-3 p-4 has-data-[slot=card-footer]:pb-4 [&>[data-slot=card-header]]:gap-1.5 [&>[data-slot=card-header]]:p-0 [&>[data-slot=card-header]>[data-slot=card-title]]:text-[28px] [&>[data-slot=card-header]>[data-slot=card-title]]:leading-tight [&>[data-slot=card-header]>[data-slot=card-title]]:font-semibold [&>[data-slot=card-header]>[data-slot=card-description]]:text-base [&>[data-slot=card-header]>[data-slot=card-description]]:leading-6 [&>[data-slot=card-content]]:p-0 [&>[data-slot=card-footer]]:mt-auto [&>[data-slot=card-footer]]:border-0 [&>[data-slot=card-footer]]:bg-transparent [&>[data-slot=card-footer]]:p-0",
        variant === "arena" && "simulation-panel gap-0 py-0 [&>[data-slot=card-header]]:flex [&>[data-slot=card-header]]:min-h-20 [&>[data-slot=card-header]]:flex-wrap [&>[data-slot=card-header]]:items-center [&>[data-slot=card-header]]:justify-between [&>[data-slot=card-header]]:gap-3 [&>[data-slot=card-header]]:border-b [&>[data-slot=card-header]]:px-5 [&>[data-slot=card-header]]:py-4 [&>[data-slot=card-content]]:min-h-0 [&>[data-slot=card-content]]:flex-1 [&>[data-slot=card-content]]:p-0 [&>[data-slot=card-footer]]:shrink-0 [&>[data-slot=card-footer]]:flex-col [&>[data-slot=card-footer]]:items-stretch [&>[data-slot=card-footer]]:gap-3 [&>[data-slot=card-footer]]:border-0 [&>[data-slot=card-footer]]:bg-transparent [&>[data-slot=card-footer]]:p-4",
        (variant === "lesson" || variant === "simulation-summary") && "simulation-panel flex-none gap-0 py-0 [--card-spacing:24px] [&>[data-slot=card-header]]:gap-4 [&>[data-slot=card-header]]:pt-(--card-spacing) [&>[data-slot=card-header]]:pb-5 [&>[data-slot=card-header]>[data-slot=card-title]]:text-2xl [&>[data-slot=card-header]>[data-slot=card-title]]:font-semibold [&>[data-slot=card-content]]:flex [&>[data-slot=card-content]]:min-h-0 [&>[data-slot=card-content]]:flex-1 [&>[data-slot=card-content]]:flex-col [&>[data-slot=card-content]]:px-0 [&>[data-slot=card-footer]]:shrink-0 [&>[data-slot=card-footer]]:gap-4 [&>[data-slot=card-footer]]:bg-transparent",
        variant === "simulation-summary" && "sm:[--card-spacing:40px] [&>[data-slot=card-header]]:gap-6 [&>[data-slot=card-header]>[data-slot=card-description]]:text-base [&>[data-slot=card-header]>[data-slot=card-description]]:leading-relaxed",
        variant === "overview" && "gap-4 [--card-spacing:20px] [&>[data-slot=card-footer]]:border-0 [&>[data-slot=card-footer]]:bg-transparent [&>[data-slot=card-footer]]:pt-0 [&>[data-slot=card-footer]]:pb-3 [&>[data-slot=card-header]>[data-slot=card-action]]:row-span-1",
        variant === "metric" && "gap-1.5 py-4 [--card-spacing:20px] [&>[data-slot=card-header]]:grid-rows-1 [&>[data-slot=card-header]]:items-center [&>[data-slot=card-header]>[data-slot=card-action]]:row-span-1 [&>[data-slot=card-header]>[data-slot=card-description]]:text-xs",
        variant === "context-conversation" && "gap-0 py-0 [--card-spacing:24px] [&>[data-slot=card-header]]:min-h-14 [&>[data-slot=card-header]]:grid-cols-[auto_1fr] [&>[data-slot=card-header]]:content-center [&>[data-slot=card-header]]:items-center [&>[data-slot=card-header]]:gap-2.5 [&>[data-slot=card-header]]:border-b [&>[data-slot=card-header]]:border-border [&>[data-slot=card-header]>[data-slot=card-title]]:font-semibold [&>[data-slot=card-content]]:p-0 [&>[data-slot=card-footer]]:border-0 [&>[data-slot=card-footer]]:bg-transparent [&>[data-slot=card-footer]]:p-5 [&_[data-slot=input-group]]:bg-card",
        variant === "context-summary" && "gap-6 [--card-spacing:24px] [&>[data-slot=card-header]]:gap-3 [&>[data-slot=card-header]>[data-slot=card-title]]:text-lg [&>[data-slot=card-header]>[data-slot=card-title]]:font-semibold [&>[data-slot=card-header]>[data-slot=card-description]]:text-[13px] [&_[data-slot=card-footer]]:flex-col [&_[data-slot=card-footer]]:gap-3 [&_[data-slot=card-footer]]:border-0 [&_[data-slot=card-footer]]:bg-transparent [&_[data-slot=card-footer]]:p-6 [&_[data-slot=card-footer]]:pt-0",
        variant === "preview" && "gap-0 rounded-[20px] border-border/70 bg-card/70 py-0 shadow-surface backdrop-blur-md [&>[data-slot=card-header]]:min-h-10 [&>[data-slot=card-header]]:grid-cols-[1fr_auto] [&>[data-slot=card-header]]:items-center [&>[data-slot=card-header]]:gap-4 [&>[data-slot=card-header]]:rounded-none [&>[data-slot=card-header]]:bg-foreground [&>[data-slot=card-header]]:px-6 [&>[data-slot=card-header]]:py-2 [&>[data-slot=card-header]]:text-card [&>[data-slot=card-header]>[data-slot=card-action]]:row-span-1 [&>[data-slot=card-header]>[data-slot=card-action]]:self-center [&>[data-slot=card-header]>[data-slot=card-title]]:text-base [&>[data-slot=card-header]>[data-slot=card-title]]:font-semibold [&>[data-slot=card-header]>[data-slot=card-title]]:leading-6 [&>[data-slot=card-content]]:p-0",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-lg px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "font-heading text-base leading-snug font-medium group-data-[size=sm]/card:text-sm",
        className
      )}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-(--card-spacing)", className)}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center rounded-b-lg border-t bg-muted/50 p-(--card-spacing)",
        className
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}

import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

function Empty({ className, variant = "default", ...props }: React.ComponentProps<"div"> & { variant?: "default" | "panel" | "conversation" }) {
  return (
    <div
      data-slot="empty"
      className={cn(
        "flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-4 rounded-lg border-dashed p-6 text-center text-balance",
        variant === "panel" && "gap-6 border border-solid bg-card p-4 sm:p-12 [&>[data-slot=empty-header]]:max-w-[480px] [&>[data-slot=empty-header]]:gap-3 [&_[data-slot=empty-icon]]:mb-0 [&_[data-slot=empty-title]]:text-2xl [&_[data-slot=empty-title]]:leading-tight [&_[data-slot=empty-title]]:font-semibold [&_[data-slot=empty-description]]:max-w-[315px] [&_[data-slot=empty-description]]:text-wrap",
        variant === "conversation" && "p-0 [&>[data-slot=empty-header]]:max-w-none [&>[data-slot=empty-header]]:gap-4 [&_[data-slot=empty-icon]]:mb-0 [&_[data-slot=empty-title]]:text-xl sm:[&_[data-slot=empty-title]]:text-2xl [&_[data-slot=empty-title]]:leading-tight [&_[data-slot=empty-title]]:font-semibold [&_[data-slot=empty-description]]:text-wrap",
        className
      )}
      {...props}
    />
  )
}

function EmptyHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-header"
      className={cn("flex max-w-sm flex-col items-center gap-2", className)}
      {...props}
    />
  )
}

const emptyMediaVariants = cva(
  "mb-2 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        icon: "flex size-8 shrink-0 items-center justify-center rounded-sm bg-muted text-foreground [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function EmptyMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof emptyMediaVariants>) {
  return (
    <div
      data-slot="empty-icon"
      data-variant={variant}
      className={cn(emptyMediaVariants({ variant, className }))}
      {...props}
    />
  )
}

function EmptyTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-title"
      className={cn(
        "font-heading text-sm font-medium",
        className
      )}
      {...props}
    />
  )
}

function EmptyDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <div
      data-slot="empty-description"
      className={cn(
        "text-sm/relaxed text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function EmptyContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-content"
      className={cn(
        "flex w-full max-w-sm min-w-0 flex-col items-center gap-2.5 text-sm text-balance",
        className
      )}
      {...props}
    />
  )
}

export {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
}


import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// Semantic alerts keep neutral text: only the border and icon convey the state.
// Result variants animate on entry, except when reduced motion is requested.
const alertVariants = cva(
  "group/alert relative grid w-full content-start gap-y-1 rounded-lg border p-4 text-left text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:grid-cols-[1rem_1fr] has-[>svg]:gap-x-3 *:[svg]:row-span-2 *:[svg]:self-start *:[svg]:translate-y-0.5 *:[svg]:text-muted-foreground *:[svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground",
        muted: "border-transparent bg-muted/70 px-3.5 py-3 text-foreground *:data-[slot=alert-description]:text-[13px] *:data-[slot=alert-description]:leading-5",
        success: "border-success bg-card text-card-foreground *:[svg]:text-success",
        destructive:
          "border-destructive bg-card text-card-foreground *:[svg]:text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      data-variant={variant ?? "default"}
      role="alert"
      className={cn(
        alertVariants({ variant }),
        (variant === "success" || variant === "destructive") &&
          "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200 motion-safe:ease-out",
        className
      )}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "text-balance font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-pretty text-sm text-muted-foreground [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  )
}


export { Alert, AlertTitle, AlertDescription }

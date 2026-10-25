import * as React from "react"

import { cn } from "@/lib/utils"

function Input({
  className,
  type,
  controlSize = "default",
  variant = "default",
  ...props
}: React.ComponentProps<"input"> & { controlSize?: "default" | "lg"; variant?: "default" | "subtle" }) {
  return (
    <input
      type={type}
      data-slot="input"
      data-control-size={controlSize}
      className={cn(
        "h-11 w-full min-w-0 rounded-sm border border-input bg-card px-3 py-1 text-base transition-colors duration-(--motion-fast) outline-none file:inline-flex file:h-6 file:cursor-pointer file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        controlSize === "lg" && "h-[50px]",
        variant === "subtle" && "border-border md:text-[13px]",
        className
      )}
      {...props}
    />
  )
}

export { Input }


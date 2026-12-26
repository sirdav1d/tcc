import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex cursor-pointer shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-(--motion-fast) outline-none select-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        inverse: "bg-foreground text-background hover:bg-foreground/85",
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        "outline-primary": "border-primary bg-background text-primary hover:bg-primary/10",
        "outline-destructive": "border-border bg-transparent text-inherit hover:border-destructive hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-destructive/40 [&_svg]:text-current",
        filter: "rounded-sm border-border bg-card font-normal hover:bg-muted aria-expanded:bg-muted",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        "ghost-inverse": "text-background/70 hover:text-background [&_svg]:text-current",
        plain: "rounded-sm bg-transparent text-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        "destructive-solid": "bg-destructive font-medium text-background hover:bg-destructive/90 focus-visible:ring-destructive/40",
        "success-solid": "bg-success font-medium text-background hover:bg-success/90 focus-visible:ring-success/40",
        link: "text-foreground underline-offset-4 hover:underline",
        "link-primary": "text-primary hover:underline underline-offset-4 [&_svg]:text-current",
        "link-muted": "text-muted-foreground hover:underline underline-offset-4",
      },
      size: {
        default:
          "h-11 gap-2 px-5",
        xs: "h-8 gap-1 px-3 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-10 gap-1.5 px-4 text-sm [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-3 px-6 text-base",
        inline: "h-auto gap-2 p-0 font-normal max-md:text-[13px]",
        "inline-sm": "h-auto gap-2 p-0 text-xs font-normal",
        icon: "size-11",
        "icon-compact": "size-6 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-xs":
          "size-8 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-10",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }

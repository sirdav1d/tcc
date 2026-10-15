"use client"

import * as React from "react"
import * as RechartsPrimitive from "recharts"
import type { TooltipValueType } from "recharts"

import { cn } from "@/lib/utils"

// Format: { THEME_NAME: CSS_SELECTOR }
const THEMES = { light: "", dark: ".dark" } as const

const INITIAL_DIMENSION = { width: 320, height: 200 } as const
type TooltipNameType = number | string

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode
    icon?: React.ComponentType
  } & (
    | { color?: string; theme?: never }
    | { color?: never; theme: Record<keyof typeof THEMES, string> }
  )
>

type ChartContextProps = {
  config: ChartConfig
}

const ChartContext = React.createContext<ChartContextProps | null>(null)

function useChart() {
  const context = React.useContext(ChartContext)

  if (!context) {
    throw new Error("useChart must be used within a <ChartContainer />")
  }

  return context
}

function ChartContainer({
  id,
  className,
  children,
  config,
  initialDimension = INITIAL_DIMENSION,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig
  children: React.ComponentProps<
    typeof RechartsPrimitive.ResponsiveContainer
  >["children"]
  initialDimension?: {
    width: number
    height: number
  }
}) {
  const uniqueId = React.useId()
  const chartId = `chart-${id ?? uniqueId.replace(/:/g, "")}`

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-polar-grid_[stroke='#ccc']]:stroke-border [&_.recharts-radial-bar-background-sector]:fill-muted [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted [&_.recharts-reference-line_[stroke='#ccc']]:stroke-border [&_.recharts-sector]:outline-hidden [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-surface]:outline-hidden",
          className
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer
          initialDimension={initialDimension}
        >
          {children}
        </RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

const ChartStyle = ({ id, config }: { id: string; config: ChartConfig }) => {
  const colorConfig = Object.entries(config).filter(
    ([, config]) => config.theme ?? config.color
  )

  if (!colorConfig.length) {
    return null
  }

  return (
    <style
      dangerouslySetInnerHTML={{
        __html: Object.entries(THEMES)
          .map(
            ([theme, prefix]) => `
${prefix} [data-chart=${id}] {
${colorConfig
  .map(([key, itemConfig]) => {
    const color =
      itemConfig.theme?.[theme as keyof typeof itemConfig.theme] ??
      itemConfig.color
    return color ? `  --color-${key}: ${color};` : null
  })
  .join("\n")}
}
`
          )
          .join("\n"),
      }}
    />
  )
}

const ChartTooltip = RechartsPrimitive.Tooltip

type TooltipContentProps = React.ComponentProps<typeof RechartsPrimitive.Tooltip> &
  React.ComponentProps<"div"> & {
    hideLabel?: boolean
    hideIndicator?: boolean
    indicator?: "line" | "dot" | "dashed"
    nameKey?: string
    labelKey?: string
    valueFormatter?: (value: TooltipValueType) => React.ReactNode
  } & Omit<RechartsPrimitive.DefaultTooltipContentProps<TooltipValueType, TooltipNameType>, "accessibilityLayer">

type TooltipItem = NonNullable<TooltipContentProps["payload"]>[number]

function resolveTooltipLabel(props: TooltipContentProps, config: ChartConfig) {
  if (props.hideLabel || !props.payload?.length) return null
  const item = props.payload[0]
  const key = tooltipLabelKey(item, props.labelKey)
  const itemConfig = getPayloadConfigFromPayload(config, item, key)
  if (!props.labelKey && typeof props.label === "string") {
    return config[props.label]?.label ?? props.label
  }
  return itemConfig?.label
}

function tooltipLabelKey(item: TooltipItem, labelKey?: string) {
  return String(labelKey ?? item.dataKey ?? item.name ?? "value")
}

function TooltipLabel({ options }: { options: TooltipContentProps }) {
  const { config } = useChart()
  if (options.hideLabel || !options.payload?.length) return null
  const label = resolveTooltipLabel(options, config)
  const value = options.labelFormatter ? options.labelFormatter(label, options.payload) : label
  if (!value) return null
  return <div className={cn("font-medium", options.labelClassName)}>{value}</div>
}

function TooltipIndicator({ item, options, nested }: { item: TooltipItem; options: TooltipContentProps; nested: boolean }) {
  const { config } = useChart()
  const itemConfig = getTooltipItemConfig(config, item, options.nameKey)
  if (itemConfig?.icon) return <itemConfig.icon />
  if (options.hideIndicator) return null
  const indicator = options.indicator ?? "dot"
  const color = options.color ?? item.payload?.fill ?? item.color
  return <div
    className={cn("shrink-0 rounded-[2px] border-(--color-border) bg-(--color-bg)", {
      "h-2.5 w-2.5": indicator === "dot",
      "w-1": indicator === "line",
      "w-0 border-[1.5px] border-dashed bg-transparent": indicator === "dashed",
      "my-0.5": nested && indicator === "dashed",
    })}
    style={{ "--color-bg": color, "--color-border": color } as React.CSSProperties}
  />
}

function getTooltipItemConfig(config: ChartConfig, item: TooltipItem, nameKey?: string) {
  return getPayloadConfigFromPayload(config, item, String(nameKey ?? item.name ?? item.dataKey ?? "value"))
}

function TooltipValue({ value, formatter }: { value: TooltipItem["value"]; formatter: TooltipContentProps["valueFormatter"] }) {
  if (value == null) return null
  const formatted = formatter ? formatter(value) : formatTooltipValue(value)
  return <span className="font-mono font-medium text-foreground tabular-nums">{formatted}</span>
}

function formatTooltipValue(value: TooltipValueType) {
  return typeof value === "number" ? value.toLocaleString("pt-BR") : String(value)
}

type TooltipEntryProps = { item: TooltipItem; index: number; options: TooltipContentProps; nested: boolean }

function TooltipEntry(props: TooltipEntryProps) {
  return <div className={cn(
    "flex w-full flex-wrap items-stretch gap-2 [&>svg]:h-2.5 [&>svg]:w-2.5 [&>svg]:text-muted-foreground",
    (props.options.indicator ?? "dot") === "dot" && "items-center"
  )}><TooltipEntryContent {...props} /></div>
}

function TooltipEntryContent({ item, index, options, nested }: TooltipEntryProps) {
  const { config } = useChart()
  const itemConfig = getTooltipItemConfig(config, item, options.nameKey)
  if (options.formatter && item.value !== undefined && item.name) {
    return options.formatter(item.value, item.name, item, index, item.payload)
  }
  return <>
    <TooltipIndicator item={item} options={options} nested={nested} />
    <div className={cn("flex flex-1 justify-between leading-none", nested ? "items-end" : "items-center")}>
      <div className="grid gap-1.5">
        {nested && <TooltipLabel options={options} />}
        <span className="text-muted-foreground">{itemConfig?.label ?? item.name}</span>
      </div>
      <TooltipValue value={item.value} formatter={options.valueFormatter} />
    </div>
  </>
}

function ChartTooltipContent(props: TooltipContentProps) {
  if (!props.active || !props.payload?.length) return null
  const nested = props.payload.length === 1 && (props.indicator ?? "dot") !== "dot"
  return <div role="status" aria-live="polite" className={cn(
    "grid min-w-32 items-start gap-1.5 rounded-md border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl",
    props.className
  )}>
    {!nested && <TooltipLabel options={props} />}
    <div className="grid gap-1.5">
      {props.payload.filter(item => item.type !== "none").map((item, index) =>
        <TooltipEntry key={index} item={item} index={index} options={props} nested={nested} />
      )}
    </div>
  </div>
}
const ChartLegend = RechartsPrimitive.Legend

function ChartLegendContent({
  className,
  hideIcon = false,
  payload,
  verticalAlign = "bottom",
  nameKey,
}: React.ComponentProps<"div"> & {
  hideIcon?: boolean
  nameKey?: string
} & RechartsPrimitive.DefaultLegendContentProps) {
  const { config } = useChart()

  if (!payload?.length) {
    return null
  }

  return (
    <div
      className={cn(
        "flex items-center justify-center gap-4",
        verticalAlign === "top" ? "pb-3" : "pt-3",
        className
      )}
    >
      {payload
        .filter((item) => item.type !== "none")
        .map((item, index) => {
          const key = `${nameKey ?? item.dataKey ?? "value"}`
          const itemConfig = getPayloadConfigFromPayload(config, item, key)

          return (
            <div
              key={index}
              className={cn(
                "flex items-center gap-1.5 [&>svg]:h-3 [&>svg]:w-3 [&>svg]:text-muted-foreground"
              )}
            >
              {itemConfig?.icon && !hideIcon ? (
                <itemConfig.icon />
              ) : (
                <div
                  className="h-2 w-2 shrink-0 rounded-[2px]"
                  style={{
                    backgroundColor: item.color,
                  }}
                />
              )}
              {itemConfig?.label}
            </div>
          )
        })}
    </div>
  )
}

function stringProperty(value: unknown, key: string): string | undefined {
  if (typeof value !== "object" || value === null) return undefined
  const property = (value as Record<string, unknown>)[key]
  return typeof property === "string" ? property : undefined
}

function getPayloadConfigFromPayload(config: ChartConfig, payload: unknown, key: string) {
  if (typeof payload !== "object" || payload === null) return undefined
  const nested = "payload" in payload ? payload.payload : undefined
  const configKey = stringProperty(payload, key) ?? stringProperty(nested, key) ?? key
  return config[configKey] ?? config[key]
}

export {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent }

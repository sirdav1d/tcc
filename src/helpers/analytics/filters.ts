export type AnalyticsDateRange = {
  from?: string;
  to?: string;
  label: string;
  query: string;
};

const presetDays = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
} as const;

type AnalyticsPreset = keyof typeof presetDays;

export function parseAnalyticsDateRange(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
  now = new Date()
): AnalyticsDateRange {
  const params = input instanceof URLSearchParams ? input : objectToSearchParams(input);
  const preset = params.get("period");
  const fromParam = params.get("from");
  const toParam = params.get("to");

  if (isPreset(preset)) {
    const to = endOfDay(now);
    const from = startOfDay(addDays(now, -(presetDays[preset] - 1)));

    return buildRange({
      from,
      to,
      label: `Ultimos ${presetDays[preset]} dias`,
    });
  }

  const from = parseDateBoundary(fromParam, "start");
  const to = parseDateBoundary(toParam, "end");

  if (from || to) {
    return buildRange({
      from,
      to,
      label: [formatDateLabel(from, "Desde"), formatDateLabel(to, "Ate")]
        .filter(Boolean)
        .join(" - "),
    });
  }

  return buildRange({
    label: "Ultimos 7 dias",
    from: startOfDay(addDays(now, -6)),
    to: endOfDay(now),
    queryPreset: "7d",
  });
}

function buildRange(input: {
  from?: Date;
  to?: Date;
  label: string;
  queryPreset?: AnalyticsPreset;
}): AnalyticsDateRange {
  const params = new URLSearchParams();

  if (input.queryPreset) {
    params.set("period", input.queryPreset);
  } else {
    if (input.from) params.set("from", input.from.toISOString().slice(0, 10));
    if (input.to) params.set("to", input.to.toISOString().slice(0, 10));
  }

  return {
    from: input.from?.toISOString(),
    to: input.to?.toISOString(),
    label: input.label,
    query: params.toString(),
  };
}

function parseDateBoundary(value: string | null, boundary: "start" | "end") {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }

  return boundary === "start" ? startOfDay(parsed) : endOfDay(parsed);
}

function objectToSearchParams(input: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(input)) {
    if (typeof value === "string") {
      params.set(key, value);
    }
  }

  return params;
}

function isPreset(value: string | null): value is AnalyticsPreset {
  return value === "7d" || value === "30d" || value === "90d";
}

function startOfDay(value: Date) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

function endOfDay(value: Date) {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate(), 23, 59, 59, 999)
  );
}

function addDays(value: Date, days: number) {
  const next = new Date(value);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function formatDateLabel(value: Date | undefined, prefix: string) {
  return value ? `${prefix} ${value.toISOString().slice(0, 10)}` : "";
}

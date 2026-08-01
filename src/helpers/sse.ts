export type ParsedSseBlock = {
  event: string;
  data: unknown;
};

export function parseSseBlock(raw: string): ParsedSseBlock | null {
  const lines = raw.split(/\r?\n/);
  const event = lines
    .find((line) => line.startsWith("event:"))
    ?.replace(/^event:\s?/, "")
    .trim();
  const data = lines
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.replace(/^data:\s?/, ""))
    .join("\n");

  if (!event || !data) {
    return null;
  }

  return {
    event,
    data: JSON.parse(data),
  };
}

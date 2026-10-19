type ParsedSseBlock = {
  event: string;
  data: unknown;
};

export function splitSseEventBlocks(buffer: string) {
  const blocks = buffer.split(/\r?\n\r?\n/);
  return { complete: blocks.slice(0, -1).filter(Boolean), remainder: blocks.at(-1) ?? "" };
}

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

import { parseSseBlock } from "@/helpers/sse";

export async function readSseEvents(response: Response) {
  const body = await response.text();
  return body.trim().split("\n\n").map(parseSseBlock).filter((event) => event !== null);
}

import { describe, expect, it } from "vitest";
import { parseSseBlock } from "@/helpers/sse";

describe("SSE parsing", () => {
  it("parses event data split across multiple data lines", () => {
    const parsed = parseSseBlock(
      'event: final\ndata: {"evaluation":\ndata: {"leadReplyText":"ok"}}'
    );

    expect(parsed).toEqual({
      event: "final",
      data: {
        evaluation: {
          leadReplyText: "ok",
        },
      },
    });
  });

  it("returns null for incomplete SSE blocks", () => {
    expect(parseSseBlock("event: token")).toBeNull();
    expect(parseSseBlock('data: {"text":"oi"}')).toBeNull();
  });
});

import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

type BraceAst = {
  type: string;
  nodes?: BraceAst[];
  value?: string;
};

type BraceProcessor = (input: string | BraceAst) => unknown;

const require = createRequire(import.meta.url);
const braces = require("braces") as {
  parse: (input: string) => BraceAst;
  compile: BraceProcessor;
  expand: BraceProcessor;
  stringify: BraceProcessor;
};

function nestedAst(depth: number): BraceAst {
  let node: BraceAst = { type: "text", value: "x" };
  for (let index = 0; index < depth; index++) {
    node = { type: "paren", nodes: [node] };
  }
  return { type: "root", nodes: [node] };
}

describe("brace pattern security", () => {
  it.each(["parse", "compile", "expand", "stringify"] as const)(
    "%s rejects deeply nested strings before stack exhaustion",
    (method) => {
      for (const [open, close] of [["{", "}"], ["(", ")"]]) {
        const pattern = open.repeat(4_990) + "x" + close.repeat(4_990);
        expect(() => braces[method](pattern)).toThrow(/Input depth/);
      }
    },
  );

  it.each(["compile", "expand", "stringify"] as const)(
    "%s bounds traversal of caller-supplied ASTs",
    (method) => {
      expect(() => braces[method](nestedAst(4_990))).toThrow(/AST depth/);
      const cyclic: BraceAst = { type: "root", nodes: [] };
      cyclic.nodes?.push(cyclic);
      expect(() => braces[method](cyclic)).toThrow(/AST depth/);
    },
  );

  it("preserves glob expansion, numeric ranges and string round trips", () => {
    expect(braces.expand("src/{actions,helpers}/**/*.{ts,tsx}")).toEqual([
      "src/actions/**/*.ts",
      "src/actions/**/*.tsx",
      "src/helpers/**/*.ts",
      "src/helpers/**/*.tsx",
    ]);
    expect(braces.expand("file-{01..03}.txt")).toEqual([
      "file-01.txt", "file-02.txt", "file-03.txt",
    ]);
    expect(braces.stringify(braces.parse("src/{actions,helpers}/**/*.ts")))
      .toBe("src/{actions,helpers}/**/*.ts");
    const regex = new RegExp(`^${braces.compile("file-{01..03}.txt")}$`);
    expect(regex.test("file-02.txt")).toBe(true);
    expect(regex.test("file-04.txt")).toBe(false);
  });
});

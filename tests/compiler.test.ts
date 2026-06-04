import { describe, expect, test } from "bun:test";
import { compileToJavascript } from "../src/compiler";
import { transpile } from "../src/transpiler";
import type { CompileError } from "../src/compiler";
import type { Node } from "../src/ast";

describe("compiler integration", () => {
  test("compiles a representative Lume program", () => {
    const source = [
      "let width = 10;",
      "let height: Number = 4;",
      "let area = width * height;",
      "let scaled = (area + 2) ** 2;",
      'let label: String = "area";',
      "let ok: Boolean = area >= 40 && true;",
      "{",
      "  let area: String = label;",
      "}",
      "if ok {",
      '  let label: String = "inside";',
      "}",
    ].join("\n");

    const result = compileToJavascript(source);

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected compilation to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toBe(
      [
        "let width = 10;",
        "let height = 4;",
        "let area = (width * height);",
        "let scaled = ((area + 2) ** 2);",
        'let label = "area";',
        "let ok = ((area >= 40) && true);",
        "{",
        "  let area = label;",
        "}",
        "if (ok) {",
        '  let label = "inside";',
        "}",
      ].join("\n"),
    );
  });

  test("reports tokenizer, parser, and typechecker failures at the correct stage", () => {
    const tokenizerFailure = compileToJavascript("let value = @;");
    expect(tokenizerFailure.isErr()).toBe(true);
    if (!tokenizerFailure.isErr()) throw new Error("Expected tokenizer failure");
    expect(tokenizerFailure.error.stage).toBe("tokenizer");

    const parserFailure = compileToJavascript("let value = 1");
    expect(parserFailure.isErr()).toBe(true);
    if (!parserFailure.isErr()) throw new Error("Expected parser failure");
    expect(parserFailure.error.stage).toBe("parser");

    const typecheckerFailure = compileToJavascript("let value = missing;");
    expect(typecheckerFailure.isErr()).toBe(true);
    if (!typecheckerFailure.isErr()) throw new Error("Expected typechecker failure");
    expect(typecheckerFailure.error.stage).toBe("typechecker");
  });

  test("transpiler failures are represented as compiler errors", () => {
    const result = transpile({ type: "NOT_A_NODE" } as unknown as Node).mapErr(
      (error): CompileError => ({ stage: "transpiler", error }),
    );

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error("Expected transpiler failure");
    expect(result.error).toEqual({
      stage: "transpiler",
      error: { type: "UNSUPPORTED_NODE", nodeType: "NOT_A_NODE" },
    });
  });
});

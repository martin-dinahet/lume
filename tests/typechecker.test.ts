import { describe, expect, test } from "bun:test";
import { parse } from "../src/parser";
import { tokenize } from "../src/tokenizer";
import { typecheck } from "../src/typechecker";

function typecheckSource(source: string) {
  const tokens = tokenize(source);
  expect(tokens.isOk()).toBe(true);
  if (!tokens.isOk()) throw new Error(`Expected tokenization to succeed: ${JSON.stringify(tokens.error)}`);

  const ast = parse(tokens.value, source.length);
  expect(ast.isOk()).toBe(true);
  if (!ast.isOk()) throw new Error(`Expected parsing to succeed: ${JSON.stringify(ast.error)}`);

  return typecheck(ast.value);
}

describe("typechecker", () => {
  test("accepts inferred and annotated bindings", () => {
    const result = typecheckSource('let width = 10;\nlet label: String = "area";\nlet area: Number = width * 2;');

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected typechecking to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value.type).toBe("PROGRAM");
  });

  test("accepts booleans, comparisons, logical operators, and unary not", () => {
    const sources = [
      "let value: Boolean = true;",
      "let same: Boolean = 1 == 1;",
      "let ordered: Boolean = 1 < 2 && true;",
      "let inverted: Boolean = !false;",
    ];

    for (const source of sources) {
      const result = typecheckSource(source);
      expect(result.isOk()).toBe(true);
      if (!result.isOk()) throw new Error(`Expected typechecking to succeed: ${JSON.stringify(result.error)}`);
    }
  });

  test("accepts lexical blocks, parent lookup, if bodies, and child shadowing", () => {
    const result = typecheckSource(
      [
        "let value: Number = 1;",
        "{",
        "  let copy = value;",
        "  let value: String = \"shadow\";",
        "}",
        "if value == 1 {",
        "  let label: String = \"matched\";",
        "}",
      ].join("\n"),
    );

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected typechecking to succeed: ${JSON.stringify(result.error)}`);
  });

  test("rejects duplicate locals with the previous definition span", () => {
    const result = typecheckSource("let value = 1;\nlet value = 2;");

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error("Expected duplicate local to fail");

    expect(result.error).toEqual({
      type: "DUPLICATE_LOCAL",
      name: "value",
      position: 19,
      length: 5,
      previousPosition: 4,
      previousLength: 5,
    });

    const blockResult = typecheckSource("{ let value = 1; let value = 2; }");
    expect(blockResult.isErr()).toBe(true);
    if (!blockResult.isErr()) throw new Error("Expected duplicate local in block to fail");
    expect(blockResult.error).toEqual({
      type: "DUPLICATE_LOCAL",
      name: "value",
      position: 21,
      length: 5,
      previousPosition: 6,
      previousLength: 5,
    });
  });

  test("rejects unknown identifiers", () => {
    const result = typecheckSource("let value = missing + 1;");

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error("Expected unknown identifier to fail");

    expect(result.error).toEqual({
      type: "UNKNOWN_IDENTIFIER",
      name: "missing",
      position: 12,
      length: 7,
    });

    const blockLocal = typecheckSource("{ let local = 1; }\nlet value = local;");
    expect(blockLocal.isErr()).toBe(true);
    if (!blockLocal.isErr()) throw new Error("Expected block-local reference to fail");
    expect(blockLocal.error).toEqual({
      type: "UNKNOWN_IDENTIFIER",
      name: "local",
      position: 31,
      length: 5,
    });
  });

  test("rejects unknown type annotations", () => {
    const result = typecheckSource("let value: num = 1;");

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error("Expected unknown type to fail");

    expect(result.error).toEqual({
      type: "UNKNOWN_TYPE",
      name: "num",
      position: 11,
      length: 3,
    });
  });

  test("rejects annotation mismatches", () => {
    const result = typecheckSource('let value: Number = "oops";');

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error("Expected type mismatch to fail");

    expect(result.error).toEqual({
      type: "TYPE_MISMATCH",
      expected: "Number",
      got: "String",
      position: 11,
      length: 6,
    });
  });

  test("rejects string operands in numeric binary expressions", () => {
    const result = typecheckSource('let label = "area";\nlet value = label + 1;');

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error("Expected string operand to fail");

    expect(result.error).toEqual({
      type: "TYPE_MISMATCH",
      expected: "Number",
      got: "String",
      position: 32,
      length: 5,
    });
  });

  test("rejects invalid comparison, logical, and unary operands", () => {
    const invalidComparison = typecheckSource('let value = "x" < 1;');
    expect(invalidComparison.isErr()).toBe(true);
    if (!invalidComparison.isErr()) throw new Error("Expected invalid comparison to fail");
    expect(invalidComparison.error).toEqual({
      type: "TYPE_MISMATCH",
      expected: "String",
      got: "Number",
      position: 18,
      length: 1,
    });

    const invalidLogical = typecheckSource("let value = 1 && true;");
    expect(invalidLogical.isErr()).toBe(true);
    if (!invalidLogical.isErr()) throw new Error("Expected invalid logical expression to fail");
    expect(invalidLogical.error).toEqual({
      type: "TYPE_MISMATCH",
      expected: "Boolean",
      got: "Number",
      position: 12,
      length: 1,
    });

    const invalidUnary = typecheckSource("let value = !1;");
    expect(invalidUnary.isErr()).toBe(true);
    if (!invalidUnary.isErr()) throw new Error("Expected invalid unary expression to fail");
    expect(invalidUnary.error).toEqual({
      type: "TYPE_MISMATCH",
      expected: "Boolean",
      got: "Number",
      position: 13,
      length: 1,
    });
  });

  test("rejects non-Boolean if conditions", () => {
    const result = typecheckSource("if 1 { let value = 2; }");

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error("Expected non-Boolean if condition to fail");

    expect(result.error).toEqual({
      type: "TYPE_MISMATCH",
      expected: "Boolean",
      got: "Number",
      position: 3,
      length: 1,
    });
  });
});

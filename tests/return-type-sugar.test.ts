import { describe, expect, test } from "bun:test";
import type { FunctionDeclarationNode, ProgramNode } from "../src/ast";
import { Compiler } from "../src/compiler";
import { Parser } from "../src/parser";
import { Tokenizer } from "../src/tokenizer";

function parse(source: string): ProgramNode {
  const tokens = Tokenizer.tokenize(source);
  expect(tokens.isSuccess()).toBe(true);

  const ast = Parser.parse(tokens.unwrapOrThrow(), source.length);
  expect(ast.isSuccess()).toBe(true);

  const program = ast.unwrapOrThrow();
  expect(program.type).toBe("PROGRAM");
  return program as ProgramNode;
}

function compile(source: string) {
  return Compiler.compileToJavascript(source);
}

describe("function return type sugar", () => {
  test("tokenizes question marks", () => {
    const tokens = Tokenizer.tokenize("fn value() -> Number ? { return value(); }");

    expect(tokens.isSuccess()).toBe(true);
    expect(tokens.unwrapOrThrow().some((token) => token.type === "QUESTION_SYMBOL")).toBe(true);
  });

  test("parses plain, option, and result return annotations", () => {
    const program = parse(`
      type AppError {
        message: String,
      }

      fn plain() -> Number {
        return 1;
      }

      fn optional() -> Number ? {
        return optional();
      }

      fn fallible() -> Void ? AppError {
        return fallible();
      }
    `);

    const functions = program.body.filter((node): node is FunctionDeclarationNode => node.type === "FUNCTION_DECLARATION");

    expect(functions[0]?.returnType).toMatchObject({
      kind: "Plain",
      inner: { name: "Number" },
    });
    expect(functions[1]?.returnType).toMatchObject({
      kind: "Option",
      inner: { name: "Number" },
    });
    expect(functions[2]?.returnType).toMatchObject({
      kind: "Result",
      inner: { name: "Void" },
      error: { name: "AppError" },
    });
  });

  test("accepts matching wrapper return values from function calls", () => {
    const result = compile(`
      type AppError {
        message: String,
      }

      fn optional() -> Number ? {
        return optional();
      }

      fn fallible() -> Number ? AppError {
        return fallible();
      }
    `);

    expect(result.isSuccess()).toBe(true);
  });

  test("rejects bare values returned from option functions", () => {
    const result = compile(`
      fn optional() -> Number ? {
        return 1;
      }
    `);

    if (!result.isFailure()) throw new Error("Expected option function compilation to fail.");
    expect(result.error).toMatchObject({
      stage: "typechecker",
      error: {
        type: "RETURN_TYPE_MISMATCH",
        expected: "Option<Number>",
        got: "Number",
      },
    });
  });

  test("rejects bare values returned from result functions", () => {
    const result = compile(`
      type AppError {
        message: String,
      }

      fn fallible() -> Number ? AppError {
        return 1;
      }
    `);

    if (!result.isFailure()) throw new Error("Expected result function compilation to fail.");
    expect(result.error).toMatchObject({
      stage: "typechecker",
      error: {
        type: "RETURN_TYPE_MISMATCH",
        expected: "Result<Number, AppError>",
        got: "Number",
      },
    });
  });

  test("treats Void result functions as non-plain Void returns", () => {
    const result = compile(`
      type AppError {
        message: String,
      }

      fn save() -> Void ? AppError {
        return;
      }
    `);

    if (!result.isFailure()) throw new Error("Expected Void result function compilation to fail.");
    expect(result.error).toMatchObject({
      stage: "typechecker",
      error: {
        type: "MISSING_RETURN_VALUE",
        expected: "Result<Void, AppError>",
      },
    });
  });

  test("does not parse question marks as expression syntax", () => {
    const source = "fn value() -> Number { return 1 ? 2; }";
    const tokens = Tokenizer.tokenize(source);
    expect(tokens.isSuccess()).toBe(true);

    const ast = Parser.parse(tokens.unwrapOrThrow(), source.length);
    if (!ast.isFailure()) throw new Error("Expected expression-level question mark parsing to fail.");
    expect(ast.error).toMatchObject({
      type: "UNEXPECTED_TOKEN",
      got: "QUESTION_SYMBOL",
    });
  });
});

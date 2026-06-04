import { describe, expect, test } from "bun:test";
import type { CompileError } from "../src/compiler";
import { diagnosticFromCompileError, formatCompileError } from "../src/diagnostics";

describe("diagnostics", () => {
  test("maps every current compiler error variant to a diagnostic", () => {
    const errors: CompileError[] = [
      { stage: "cli", error: { type: "MISSING_INPUT_FILE" } },
      { stage: "file", error: { type: "READ_FAILED", path: "missing.lume", message: "not found" } },
      { stage: "tokenizer", error: { type: "UNEXPECTED_CHARACTER", input: "@", position: 0 } },
      { stage: "parser", error: { type: "UNEXPECTED_EOF", expected: "SEMICOLON_SYMBOL", position: 13 } },
      {
        stage: "parser",
        error: { type: "UNEXPECTED_TOKEN", expected: "expression", got: "SEMICOLON_SYMBOL", position: 12, length: 1 },
      },
      {
        stage: "typechecker",
        error: {
          type: "DUPLICATE_LOCAL",
          name: "value",
          position: 19,
          length: 5,
          previousPosition: 4,
          previousLength: 5,
        },
      },
      { stage: "typechecker", error: { type: "UNKNOWN_IDENTIFIER", name: "missing", position: 12, length: 7 } },
      { stage: "typechecker", error: { type: "UNKNOWN_TYPE", name: "num", position: 11, length: 3 } },
      {
        stage: "typechecker",
        error: { type: "TYPE_MISMATCH", expected: "Number", got: "String", position: 11, length: 6 },
      },
      { stage: "typechecker", error: { type: "EXPECTED_PROGRAM", got: "IDENTIFIER" } },
      { stage: "transpiler", error: { type: "UNSUPPORTED_NODE", nodeType: "NOT_A_NODE" } },
    ];

    for (const error of errors) {
      expect(diagnosticFromCompileError(error).severity).toBe("error");
    }
  });

  test("renders unexpected characters with a source underline", () => {
    expect(
      formatCompileError(
        { stage: "tokenizer", error: { type: "UNEXPECTED_CHARACTER", input: "let value = @;", position: 12 } },
        { source: "let value = @;", path: "main.lume" },
      ),
    ).toBe(
      [
        'error: unexpected character "@"',
        " --> main.lume:1:13",
        "  |",
        "1 | let value = @;",
        "  |             ^",
      ].join("\n"),
    );
  });

  test("renders EOF help for missing semicolons", () => {
    expect(
      formatCompileError(
        { stage: "parser", error: { type: "UNEXPECTED_EOF", expected: "SEMICOLON_SYMBOL", position: 13 } },
        { source: "let value = 1", path: "main.lume" },
      ),
    ).toBe(
      [
        "error: expected `;`, found end of file",
        " --> main.lume:1:14",
        "  |",
        "1 | let value = 1",
        "  |              ^",
        "help: terminate the assignment with `;`",
      ].join("\n"),
    );
  });

  test("renders block parser errors with readable braces", () => {
    expect(
      formatCompileError(
        {
          stage: "parser",
          error: { type: "UNEXPECTED_TOKEN", expected: "LBRACE_SYMBOL", got: "LET_KEYWORD", position: 8, length: 3 },
        },
        { source: "if true let value = 1;", path: "main.lume" },
      ),
    ).toBe(
      [
        "error: unexpected `let`, expected `{`",
        " --> main.lume:1:9",
        "  |",
        "1 | if true let value = 1;",
        "  |         ^^^",
      ].join("\n"),
    );

    expect(
      formatCompileError(
        { stage: "parser", error: { type: "UNEXPECTED_EOF", expected: "RBRACE_SYMBOL", position: 16 } },
        { source: "{ let value = 1;", path: "main.lume" },
      ),
    ).toBe(
      [
        "error: expected `}`, found end of file",
        " --> main.lume:1:17",
        "  |",
        "1 | { let value = 1;",
        "  |                 ^",
      ].join("\n"),
    );
  });

  test("renders unknown identifiers on multi-line sources", () => {
    expect(
      formatCompileError(
        { stage: "typechecker", error: { type: "UNKNOWN_IDENTIFIER", name: "missing", position: 27, length: 7 } },
        { source: "let known = 1;\nlet value = missing + 1;", path: "main.lume" },
      ),
    ).toBe(
      [
        "error: cannot find `missing` in this scope",
        " --> main.lume:2:13",
        "  |",
        "2 | let value = missing + 1;",
        "  |             ^^^^^^^",
      ].join("\n"),
    );
  });

  test("renders duplicate locals with notes", () => {
    expect(
      formatCompileError(
        {
          stage: "typechecker",
          error: {
            type: "DUPLICATE_LOCAL",
            name: "value",
            position: 19,
            length: 5,
            previousPosition: 4,
            previousLength: 5,
          },
        },
        { source: "let value = 1;\nlet value = 2;", path: "main.lume" },
      ),
    ).toBe(
      [
        "error: the name `value` is already defined",
        " --> main.lume:2:5",
        "  |",
        "2 | let value = 2;",
        "  |     ^^^^^",
        " --> main.lume:1:5",
        "  |",
        "1 | let value = 1;",
        "  |     ^^^^^ `value` was first defined here",
      ].join("\n"),
    );
  });

  test("renders unknown type help and type mismatch underlines", () => {
    expect(
      formatCompileError(
        { stage: "typechecker", error: { type: "UNKNOWN_TYPE", name: "bool", position: 11, length: 4 } },
        { source: "let value: bool = 1;", path: "main.lume" },
      ),
    ).toBe(
      [
        "error: unknown type `bool`",
        " --> main.lume:1:12",
        "  |",
        "1 | let value: bool = 1;",
        "  |            ^^^^",
        "help: supported types: `Number`, `String`, `Boolean`",
      ].join("\n"),
    );

    expect(
      formatCompileError(
        {
          stage: "typechecker",
          error: { type: "TYPE_MISMATCH", expected: "Number", got: "String", position: 11, length: 6 },
        },
        { source: 'let value: Number = "oops";', path: "main.lume" },
      ),
    ).toBe(
      [
        "error: expected `Number`, got `String`",
        " --> main.lume:1:12",
        "  |",
        '1 | let value: Number = "oops";',
        "  |            ^^^^^^",
      ].join("\n"),
    );
  });
});

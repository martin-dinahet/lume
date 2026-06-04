import { describe, expect, test } from "bun:test";
import type { Node } from "../src/ast";
import { transpile } from "../src/transpiler";

describe("transpiler", () => {
  test("emits declarations, erases annotations, escapes strings, booleans, and expressions", () => {
    const ast: Node = {
      type: "PROGRAM",
      body: [
        {
          type: "VARIABLE_DECLARATION",
          name: "label",
          namePosition: 4,
          nameLength: 5,
          annotation: { name: "String", position: 11, length: 6 },
          value: { type: "STRING_LITERAL", value: 'a "quote"', position: 17, length: 11 },
        },
        {
          type: "VARIABLE_DECLARATION",
          name: "total",
          namePosition: 34,
          nameLength: 5,
          value: {
            type: "BINARY_EXPRESSION",
            operator: "+",
            left: { type: "NUMBER_LITERAL", value: 1, position: 42, length: 1 },
            right: {
              type: "BINARY_EXPRESSION",
              operator: "*",
              left: { type: "NUMBER_LITERAL", value: 2, position: 46, length: 1 },
              right: { type: "NUMBER_LITERAL", value: 3, position: 50, length: 1 },
            },
          },
        },
        {
          type: "VARIABLE_DECLARATION",
          name: "enabled",
          namePosition: 54,
          nameLength: 7,
          value: {
            type: "UNARY_EXPRESSION",
            operator: "!",
            position: 64,
            length: 1,
            value: { type: "BOOLEAN_LITERAL", value: false, position: 65, length: 5 },
          },
        },
        {
          type: "BLOCK_STATEMENT",
          body: [
            {
              type: "VARIABLE_DECLARATION",
              name: "scoped",
              namePosition: 74,
              nameLength: 6,
              value: { type: "NUMBER_LITERAL", value: 4, position: 83, length: 1 },
            },
          ],
        },
        {
          type: "IF_STATEMENT",
          condition: { type: "IDENTIFIER", name: "enabled", position: 90, length: 7 },
          thenBody: [
            {
              type: "VARIABLE_DECLARATION",
              name: "branch",
              namePosition: 100,
              nameLength: 6,
              value: { type: "IDENTIFIER", name: "scoped", position: 109, length: 6 },
            },
          ],
        },
      ],
    };

    const result = transpile(ast);

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected transpilation to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toBe(
      [
        'let label = "a \\"quote\\"";',
        "let total = (1 + (2 * 3));",
        "let enabled = (!false);",
        "{",
        "  let scoped = 4;",
        "}",
        "if (enabled) {",
        "  let branch = scoped;",
        "}",
      ].join("\n"),
    );
  });

  test("returns unsupported node errors", () => {
    const result = transpile({ type: "NOT_A_NODE" } as unknown as Node);

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error("Expected unsupported node to fail");

    expect(result.error).toEqual({ type: "UNSUPPORTED_NODE", nodeType: "NOT_A_NODE" });
  });
});

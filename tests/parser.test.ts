import { describe, expect, test } from "bun:test";
import { parse } from "../src/parser";
import { tokenize } from "../src/tokenizer";

function parseSource(source: string) {
  const tokens = tokenize(source);
  expect(tokens.isOk()).toBe(true);
  if (!tokens.isOk()) throw new Error(`Expected tokenization to succeed: ${JSON.stringify(tokens.error)}`);

  return parse(tokens.value, source.length);
}

describe("parser", () => {
  test("parses declarations with annotations, literals, and identifiers", () => {
    const result = parseSource('let label: String = "total";\nlet copy = label;');

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected parsing to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toEqual({
      type: "PROGRAM",
      body: [
        {
          type: "VARIABLE_DECLARATION",
          name: "label",
          namePosition: 4,
          nameLength: 5,
          annotation: { name: "String", position: 11, length: 6 },
          value: { type: "STRING_LITERAL", value: "total", position: 20, length: 7 },
        },
        {
          type: "VARIABLE_DECLARATION",
          name: "copy",
          namePosition: 33,
          nameLength: 4,
          value: { type: "IDENTIFIER", name: "label", position: 40, length: 5 },
        },
      ],
    });
  });

  test("parses boolean literals, logical operators, comparisons, and unary not", () => {
    const result = parseSource("let value = 1 < 2 && true || !false;");

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected parsing to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toMatchObject({
      body: [
        {
          value: {
            type: "BINARY_EXPRESSION",
            operator: "||",
            left: {
              type: "BINARY_EXPRESSION",
              operator: "&&",
              left: {
                type: "BINARY_EXPRESSION",
                operator: "<",
                left: { type: "NUMBER_LITERAL", value: 1 },
                right: { type: "NUMBER_LITERAL", value: 2 },
              },
              right: { type: "BOOLEAN_LITERAL", value: true },
            },
            right: {
              type: "UNARY_EXPRESSION",
              operator: "!",
              value: { type: "BOOLEAN_LITERAL", value: false },
            },
          },
        },
      ],
    });
  });

  test("preserves numeric precedence", () => {
    const result = parseSource("let value = 1 + 2 * 3;");

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected parsing to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toMatchObject({
      body: [
        {
          value: {
            type: "BINARY_EXPRESSION",
            operator: "+",
            left: { type: "NUMBER_LITERAL", value: 1 },
            right: {
              type: "BINARY_EXPRESSION",
              operator: "*",
              left: { type: "NUMBER_LITERAL", value: 2 },
              right: { type: "NUMBER_LITERAL", value: 3 },
            },
          },
        },
      ],
    });
  });

  test("preserves right-associative exponentiation", () => {
    const result = parseSource("let value = 2 ** 3 ** 4;");

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected parsing to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toMatchObject({
      body: [
        {
          value: {
            type: "BINARY_EXPRESSION",
            operator: "**",
            left: { type: "NUMBER_LITERAL", value: 2 },
            right: {
              type: "BINARY_EXPRESSION",
              operator: "**",
              left: { type: "NUMBER_LITERAL", value: 3 },
              right: { type: "NUMBER_LITERAL", value: 4 },
            },
          },
        },
      ],
    });
  });

  test("parses parenthesized expressions", () => {
    const result = parseSource("let value = (1 + 2) * 3;");

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected parsing to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toMatchObject({
      body: [
        {
          value: {
            type: "BINARY_EXPRESSION",
            operator: "*",
            left: { type: "BINARY_EXPRESSION", operator: "+" },
            right: { type: "NUMBER_LITERAL", value: 3 },
          },
        },
      ],
    });
  });

  test("parses standalone nested blocks and if statements", () => {
    const block = parseSource("{ let outer = 1; { let inner = outer; } }");
    expect(block.isOk()).toBe(true);
    if (!block.isOk()) throw new Error(`Expected parsing to succeed: ${JSON.stringify(block.error)}`);
    expect(block.value).toMatchObject({
      body: [
        {
          type: "BLOCK_STATEMENT",
          body: [
            { type: "VARIABLE_DECLARATION", name: "outer" },
            {
              type: "BLOCK_STATEMENT",
              body: [{ type: "VARIABLE_DECLARATION", name: "inner" }],
            },
          ],
        },
      ],
    });

    const conditional = parseSource('let age = 20;\nif age >= 18 { let label: String = "adult"; }');
    expect(conditional.isOk()).toBe(true);
    if (!conditional.isOk()) throw new Error(`Expected parsing to succeed: ${JSON.stringify(conditional.error)}`);
    expect(conditional.value).toMatchObject({
      body: [
        { type: "VARIABLE_DECLARATION", name: "age" },
        {
          type: "IF_STATEMENT",
          condition: { type: "BINARY_EXPRESSION", operator: ">=" },
          thenBody: [{ type: "VARIABLE_DECLARATION", name: "label" }],
        },
      ],
    });
  });

  test("returns structured errors for malformed declarations", () => {
    const missingExpression = parseSource("let value = ;");
    expect(missingExpression.isErr()).toBe(true);
    if (!missingExpression.isErr()) throw new Error("Expected missing expression to fail");
    expect(missingExpression.error).toEqual({
      type: "UNEXPECTED_TOKEN",
      expected: "expression",
      got: "SEMICOLON_SYMBOL",
      position: 12,
      length: 1,
    });

    const missingSemicolon = parseSource("let value = 1");
    expect(missingSemicolon.isErr()).toBe(true);
    if (!missingSemicolon.isErr()) throw new Error("Expected missing semicolon to fail");
    expect(missingSemicolon.error).toEqual({
      type: "UNEXPECTED_EOF",
      expected: "SEMICOLON_SYMBOL",
      position: 13,
    });

    const missingRightParen = parseSource("let value = (1 + 2;");
    expect(missingRightParen.isErr()).toBe(true);
    if (!missingRightParen.isErr()) throw new Error("Expected missing right paren to fail");
    expect(missingRightParen.error).toEqual({
      type: "UNEXPECTED_TOKEN",
      expected: "RPAREN_SYMBOL",
      got: "SEMICOLON_SYMBOL",
      position: 18,
      length: 1,
    });

    const missingIfBrace = parseSource("if true let value = 1;");
    expect(missingIfBrace.isErr()).toBe(true);
    if (!missingIfBrace.isErr()) throw new Error("Expected missing if brace to fail");
    expect(missingIfBrace.error).toEqual({
      type: "UNEXPECTED_TOKEN",
      expected: "LBRACE_SYMBOL",
      got: "LET_KEYWORD",
      position: 8,
      length: 3,
    });

    const missingBlockEnd = parseSource("{ let value = 1;");
    expect(missingBlockEnd.isErr()).toBe(true);
    if (!missingBlockEnd.isErr()) throw new Error("Expected missing block end to fail");
    expect(missingBlockEnd.error).toEqual({
      type: "UNEXPECTED_EOF",
      expected: "RBRACE_SYMBOL",
      position: 16,
    });
  });
});

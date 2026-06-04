import { describe, expect, test } from "bun:test";
import { tokenize } from "../src/tokenizer";

describe("tokenizer", () => {
  test("recognizes the current Lume token set and preserves positions", () => {
    const result = tokenize("let value: Boolean = (2 ** 3) <= 8 && true || !false;");

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected tokenization to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toEqual([
      { type: "LET_KEYWORD", value: "let", position: 0 },
      { type: "IDENTIFIER", value: "value", position: 4 },
      { type: "COLON_SYMBOL", value: ":", position: 9 },
      { type: "IDENTIFIER", value: "Boolean", position: 11 },
      { type: "ASSIGN_SYMBOL", value: "=", position: 19 },
      { type: "LPAREN_SYMBOL", value: "(", position: 21 },
      { type: "NUMBER_LITERAL", value: "2", position: 22 },
      { type: "POW_SYMBOL", value: "**", position: 24 },
      { type: "NUMBER_LITERAL", value: "3", position: 27 },
      { type: "RPAREN_SYMBOL", value: ")", position: 28 },
      { type: "LTE_SYMBOL", value: "<=", position: 30 },
      { type: "NUMBER_LITERAL", value: "8", position: 33 },
      { type: "AND_SYMBOL", value: "&&", position: 35 },
      { type: "BOOLEAN_LITERAL", value: "true", position: 38 },
      { type: "OR_SYMBOL", value: "||", position: 43 },
      { type: "NOT_SYMBOL", value: "!", position: 46 },
      { type: "BOOLEAN_LITERAL", value: "false", position: 47 },
      { type: "SEMICOLON_SYMBOL", value: ";", position: 52 },
    ]);
  });

  test("treats keyword prefixes as identifiers", () => {
    const result = tokenize("letdown iffy trueish falsehood");

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected tokenization to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toEqual([
      { type: "IDENTIFIER", value: "letdown", position: 0 },
      { type: "IDENTIFIER", value: "iffy", position: 8 },
      { type: "IDENTIFIER", value: "trueish", position: 13 },
      { type: "IDENTIFIER", value: "falsehood", position: 21 },
    ]);
  });

  test("recognizes if and block delimiters", () => {
    const result = tokenize('if age >= 18 { let label: String = "adult"; } iffy { }');

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected tokenization to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value).toEqual([
      { type: "IF_KEYWORD", value: "if", position: 0 },
      { type: "IDENTIFIER", value: "age", position: 3 },
      { type: "GTE_SYMBOL", value: ">=", position: 7 },
      { type: "NUMBER_LITERAL", value: "18", position: 10 },
      { type: "LBRACE_SYMBOL", value: "{", position: 13 },
      { type: "LET_KEYWORD", value: "let", position: 15 },
      { type: "IDENTIFIER", value: "label", position: 19 },
      { type: "COLON_SYMBOL", value: ":", position: 24 },
      { type: "IDENTIFIER", value: "String", position: 26 },
      { type: "ASSIGN_SYMBOL", value: "=", position: 33 },
      { type: "STRING_LITERAL", value: '"adult"', position: 35 },
      { type: "SEMICOLON_SYMBOL", value: ";", position: 42 },
      { type: "RBRACE_SYMBOL", value: "}", position: 44 },
      { type: "IDENTIFIER", value: "iffy", position: 46 },
      { type: "LBRACE_SYMBOL", value: "{", position: 51 },
      { type: "RBRACE_SYMBOL", value: "}", position: 53 },
    ]);
  });

  test("keeps exponentiation distinct from multiplication", () => {
    const result = tokenize("2 ** 3 * 4");

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) throw new Error(`Expected tokenization to succeed: ${JSON.stringify(result.error)}`);

    expect(result.value.map((token) => token.type)).toEqual([
      "NUMBER_LITERAL",
      "POW_SYMBOL",
      "NUMBER_LITERAL",
      "MUL_SYMBOL",
      "NUMBER_LITERAL",
    ]);
  });

  test("returns an unexpected character error for unsupported input", () => {
    const result = tokenize("let value = @;");

    expect(result.isErr()).toBe(true);
    if (!result.isErr()) throw new Error(`Expected tokenization to fail: ${JSON.stringify(result.value)}`);

    expect(result.error).toEqual({
      type: "UNEXPECTED_CHARACTER",
      input: "let value = @;",
      position: 12,
    });
  });
});

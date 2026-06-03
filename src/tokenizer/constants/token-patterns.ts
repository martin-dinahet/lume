import type { TokenType } from "../types/token-type";

export const TOKEN_PATTERNS: [TokenType, RegExp][] = [
  ["LET_KEYWORD", /^\blet\b/],
  ["NUMBER_LITERAL", /^\d+(\.\d+)?/],
  ["STRING_LITERAL", /^"(?:\\["\\/bfnrt]|\\u[0-9a-fA-F]{4}|[^"\\])*"/],
  ["IDENTIFIER", /^[a-zA-Z_][a-zA-Z0-9_]*/],
  ["POW_SYMBOL", /^\*\*/],
  ["ADD_SYMBOL", /^\+/],
  ["SUB_SYMBOL", /^-/],
  ["MUL_SYMBOL", /^\*/],
  ["DIV_SYMBOL", /^\//],
  ["MOD_SYMBOL", /^%/],
  ["COLON_SYMBOL", /^:/],
  ["ASSIGN_SYMBOL", /^=/],
  ["LPAREN_SYMBOL", /^\(/],
  ["RPAREN_SYMBOL", /^\)/],
  ["SEMICOLON_SYMBOL", /^;/],
];

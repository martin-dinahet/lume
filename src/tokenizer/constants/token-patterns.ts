import type { TokenType } from "../types/token-type";

export const TOKEN_PATTERNS: [TokenType, RegExp][] = [
  // Keywords
  ["LET_KEYWORD", /^\blet\b/],
  ["CONST_KEYWORD", /^\bconst\b/],
  ["FN_KEYWORD", /^\bfn\b/],
  ["IF_KEYWORD", /^\bif\b/],
  ["ELSE_KEYWORD", /^\belse\b/],
  ["MATCH_KEYWORD", /^\bmatch\b/],
  ["RETURN_KEYWORD", /^\breturn\b/],
  ["STATIC_KEYWORD", /^\bstatic\b/],
  ["STRUCT_KEYWORD", /^\bstruct\b/],
  ["ENUM_KEYWORD", /^\benum\b/],
  ["IMPL_KEYWORD", /^\bimpl\b/],
  ["FOR_KEYWORD", /^\bfor\b/],

  // Literals
  ["NUMBER_LITERAL", /^\d+(\.\d+)?/],
  ["STRING_LITERAL", /^"([^"\\]|\\.)*"/],

  // Identifier
  ["IDENTIFIER", /^[a-zA-Z_][a-zA-Z0-9_]*/],

  // Arrows
  ["ARROW_SYMBOL", /^=>/],
  ["THIN_ARROW_SYMBOL", /^->/],

  // Increment / Decrement
  ["INC_SYMBOL", /^\+\+/],
  ["DEC_SYMBOL", /^--/],

  // Compound assignment
  ["ADD_ASSIGN_SYMBOL", /^\+=/],
  ["SUB_ASSIGN_SYMBOL", /^-=/],
  ["MUL_ASSIGN_SYMBOL", /^\*=/],
  ["DIV_ASSIGN_SYMBOL", /^\/=/],
  ["MOD_ASSIGN_SYMBOL", /^%=/],

  // POW
  ["POW_SYMBOL", /^\*\*/],

  // Arithmetic
  ["ADD_SYMBOL", /^\+/],
  ["SUB_SYMBOL", /^-/],
  ["MUL_SYMBOL", /^\*/],
  ["DIV_SYMBOL", /^\//],
  ["MOD_SYMBOL", /^%/],

  // Comparison
  ["EQ_SYMBOL", /^==/],
  ["NEQ_SYMBOL", /^!=/],
  ["LTE_SYMBOL", /^<=/],
  ["GTE_SYMBOL", /^>=/],
  ["LSHIFT_SYMBOL", /^<</],
  ["RSHIFT_SYMBOL", /^>>/],
  ["LT_SYMBOL", /^</],
  ["GT_SYMBOL", /^>/],

  // Assignment
  ["ASSIGN_SYMBOL", /^=/],

  // Logical
  ["AND_SYMBOL", /^&&/],
  ["OR_SYMBOL", /^\|\|/],
  ["NOT_SYMBOL", /^!/],

  // Bitwise
  ["BIT_AND_SYMBOL", /^&/],
  ["BIT_OR_SYMBOL", /^\|/],
  ["BIT_XOR_SYMBOL", /^\^/],
  ["BIT_NOT_SYMBOL", /^~/],

  // Delimiters
  ["LPAREN_SYMBOL", /^\(/],
  ["RPAREN_SYMBOL", /^\)/],
  ["LBRACE_SYMBOL", /^\{/],
  ["RBRACE_SYMBOL", /^\}/],
  ["LBRACKET_SYMBOL", /^\[/],
  ["RBRACKET_SYMBOL", /^\]/],

  // Punctuation
  ["SPREAD_SYMBOL", /^\.\.\./],
  ["DOT_SYMBOL", /^\./],
  ["SEMICOLON_SYMBOL", /^;/],
  ["DOUBLE_COLON_SYMBOL", /^::/],
  ["COLON_SYMBOL", /^:/],
  ["COMMA_SYMBOL", /^,/],
  ["QUESTION_SYMBOL", /^\?/],
  ["AT_SYMBOL", /^@/],
  ["HASH_SYMBOL", /^#/],
];

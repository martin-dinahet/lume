import type { TokenType } from "../../tokenizer";

export const BINARY_OPERATORS = new Set<TokenType>([
  "ADD_SYMBOL",
  "SUB_SYMBOL",
  "MUL_SYMBOL",
  "DIV_SYMBOL",
  "MOD_SYMBOL",
  "POW_SYMBOL",
  "EQ_SYMBOL",
  "NEQ_SYMBOL",
  "LT_SYMBOL",
  "GT_SYMBOL",
  "LTE_SYMBOL",
  "GTE_SYMBOL",
  "AND_SYMBOL",
  "OR_SYMBOL",
  "BIT_AND_SYMBOL",
  "BIT_OR_SYMBOL",
  "BIT_XOR_SYMBOL",
  "LSHIFT_SYMBOL",
  "RSHIFT_SYMBOL",
]);

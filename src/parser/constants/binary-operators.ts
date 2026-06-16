import type { TokenType } from "../../tokenizer";

export const BINARY_OPERATORS = new Set<TokenType>([
  "OR_SYMBOL",
  "AND_SYMBOL",
  "EQ_SYMBOL",
  "NEQ_SYMBOL",
  "LT_SYMBOL",
  "LTE_SYMBOL",
  "GT_SYMBOL",
  "GTE_SYMBOL",
  "ADD_SYMBOL",
  "SUB_SYMBOL",
  "MUL_SYMBOL",
  "DIV_SYMBOL",
  "MOD_SYMBOL",
  "POW_SYMBOL",
]);

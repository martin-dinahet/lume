import type { TokenType } from "../../tokenizer";

export const BINARY_OPERATORS = new Set<TokenType>([
  "ADD_SYMBOL",
  "SUB_SYMBOL",
  "MUL_SYMBOL",
  "DIV_SYMBOL",
  "MOD_SYMBOL",
  "POW_SYMBOL",
]);

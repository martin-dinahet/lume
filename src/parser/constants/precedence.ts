import type { TokenType } from "../../tokenizer";

export const PRECEDENCE = new Map<TokenType, number>([
  ["OR_SYMBOL", 1],
  ["AND_SYMBOL", 2],
  ["EQ_SYMBOL", 3],
  ["NEQ_SYMBOL", 3],
  ["LT_SYMBOL", 4],
  ["LTE_SYMBOL", 4],
  ["GT_SYMBOL", 4],
  ["GTE_SYMBOL", 4],
  ["ADD_SYMBOL", 5],
  ["SUB_SYMBOL", 5],
  ["MUL_SYMBOL", 6],
  ["DIV_SYMBOL", 6],
  ["MOD_SYMBOL", 6],
  ["POW_SYMBOL", 7],
]);

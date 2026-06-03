import type { TokenType } from "../../tokenizer";

export const PRECEDENCE = new Map<TokenType, number>([
  ["ADD_SYMBOL", 1],
  ["SUB_SYMBOL", 1],
  ["MUL_SYMBOL", 2],
  ["DIV_SYMBOL", 2],
  ["MOD_SYMBOL", 2],
  ["POW_SYMBOL", 3],
]);

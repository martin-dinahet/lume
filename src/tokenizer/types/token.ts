import type { TokenType } from "./token-type";

export type Token = {
  type: TokenType;
  value: string;
  position: number;
};

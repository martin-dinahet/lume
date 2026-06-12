import type { Node } from "../../ast";
import type { LumeType } from "./lume-type";

export type FunctionId = `fn:${number}`;

export type FunctionKind = "plain" | "scoped" | "method";

export type SymbolSpan = {
  position: number;
  length: number;
};

export type ParameterSymbol = {
  name: string;
  type: LumeType;
  span: SymbolSpan;
};

export type FunctionSymbol = {
  id: FunctionId;
  name: string;
  displayName: string;
  namespace?: string;
  kind: FunctionKind;
  receiverType?: LumeType;
  params: ParameterSymbol[];
  returnType: LumeType;
  declarationSpan: SymbolSpan;
  emittedName: string;
};

export type ResolvedCall = {
  symbol: FunctionSymbol;
  receiver?: Node;
};

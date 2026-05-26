import type { TypeReference } from "./type-reference";

export type FnParam = {
  name: string;
  valueType: TypeReference;
};

export type Node =
  | { type: "PROGRAM"; body: Node[] }
  | { type: "FN_DECLARATION"; name: string; params: FnParam[]; returnType: TypeReference; body: Node[] }
  | { type: "RETURN_STATEMENT"; value: Node }
  | { type: "EXPRESSION_STATEMENT"; value: Node }
  | { type: "CALL_EXPRESSION"; callee: string; args: Node[] }
  | { type: "BINARY_EXPRESSION"; left: Node; operator: string; right: Node }
  | { type: "IDENTIFIER"; name: string }
  | { type: "NUMBER_LITERAL"; value: number }
  | { type: "STRING_LITERAL"; value: string };

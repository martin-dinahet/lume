import type { TypeAnnotation } from "./type-annotation";

export type Node =
  | { type: "PROGRAM"; body: Node[] }
  | {
      type: "VARIABLE_DECLARATION";
      name: string;
      namePosition: number;
      nameLength: number;
      annotation?: TypeAnnotation;
      value: Node;
    }
  | { type: "BLOCK_STATEMENT"; body: Node[] }
  | { type: "IF_STATEMENT"; condition: Node; thenBody: Node[] }
  | { type: "BINARY_EXPRESSION"; left: Node; operator: string; right: Node }
  | { type: "UNARY_EXPRESSION"; operator: string; value: Node; position: number; length: number }
  | { type: "IDENTIFIER"; name: string; position: number; length: number }
  | { type: "NUMBER_LITERAL"; value: number; position: number; length: number }
  | { type: "STRING_LITERAL"; value: string; position: number; length: number }
  | { type: "BOOLEAN_LITERAL"; value: boolean; position: number; length: number };

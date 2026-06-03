export type Node =
  | { type: "PROGRAM"; body: Node[] }
  | { type: "VARIABLE_DECLARATION"; name: string; namePosition: number; nameLength: number; value: Node }
  | { type: "BINARY_EXPRESSION"; left: Node; operator: string; right: Node }
  | { type: "IDENTIFIER"; name: string; position: number; length: number }
  | { type: "NUMBER_LITERAL"; value: number; position: number; length: number };

import type { TypeAnnotation } from "./type-annotation";

export type Node =
  | ProgramNode
  | VariableDeclarationNode
  | BlockStatementNode
  | IfStatementNode
  | BinaryExpressionNode
  | UnaryExpressionNode
  | IdentifierNode
  | NumberLiteralNode
  | StringLiteralNode
  | BooleanLiteralNode;

export type ProgramNode = {
  type: "PROGRAM";
  body: Node[];
};

export type VariableDeclarationNode = {
  type: "VARIABLE_DECLARATION";
  name: string;
  namePosition: number;
  nameLength: number;
  annotation?: TypeAnnotation;
  value: Node;
};

export type BlockStatementNode = {
  type: "BLOCK_STATEMENT";
  body: Node[];
};

export type IfStatementNode = {
  type: "IF_STATEMENT";
  condition: Node;
  thenBody: Node[];
};

export type BinaryExpressionNode = {
  type: "BINARY_EXPRESSION";
  left: Node;
  operator: string;
  right: Node;
};

export type UnaryExpressionNode = {
  type: "UNARY_EXPRESSION";
  operator: string;
  value: Node;
  position: number;
  length: number;
};

export type IdentifierNode = {
  type: "IDENTIFIER";
  name: string;
  position: number;
  length: number;
};

export type NumberLiteralNode = {
  type: "NUMBER_LITERAL";
  value: number;
  position: number;
  length: number;
};

export type StringLiteralNode = {
  type: "STRING_LITERAL";
  value: string;
  position: number;
  length: number;
};

export type BooleanLiteralNode = {
  type: "BOOLEAN_LITERAL";
  value: boolean;
  position: number;
  length: number;
};

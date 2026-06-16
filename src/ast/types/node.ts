import type { ReturnType, TypeAnnotation } from "./type-annotation";

export type Node =
  | ProgramNode
  | VariableDeclarationNode
  | TypeDeclarationNode
  | TypeFieldNode
  | FunctionDeclarationNode
  | FunctionParameterNode
  | BlockStatementNode
  | IfStatementNode
  | ReturnStatementNode
  | AssignmentStatementNode
  | ExpressionStatementNode
  | BinaryExpressionNode
  | UnaryExpressionNode
  | CallExpressionNode
  | ScopedAccessExpressionNode
  | MemberAccessExpressionNode
  | StructLiteralExpressionNode
  | StructLiteralFieldNode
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

export type TypeDeclarationNode = {
  type: "TYPE_DECLARATION";
  name: string;
  namePosition: number;
  nameLength: number;
  fields: TypeFieldNode[];
};

export type TypeFieldNode = {
  type: "TYPE_FIELD";
  name: string;
  namePosition: number;
  nameLength: number;
  annotation: TypeAnnotation;
};

export type FunctionDeclarationNode = {
  type: "FUNCTION_DECLARATION";
  name: string;
  namePosition: number;
  nameLength: number;
  namespace?: IdentifierNode;
  parameters: FunctionParameterNode[];
  returnType: ReturnType;
  body: Node[];
};

export type FunctionParameterNode = {
  type: "FUNCTION_PARAMETER";
  name: string;
  namePosition: number;
  nameLength: number;
  annotation?: TypeAnnotation;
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

export type ReturnStatementNode = {
  type: "RETURN_STATEMENT";
  position: number;
  length: number;
  value?: Node;
};

export type ExpressionStatementNode = {
  type: "EXPRESSION_STATEMENT";
  value: Node;
};

export type AssignmentOperator = "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "**=";

export type AssignmentTargetNode = IdentifierNode | MemberAccessExpressionNode;

export type AssignmentStatementNode = {
  type: "ASSIGNMENT_STATEMENT";
  target: AssignmentTargetNode;
  operator: AssignmentOperator;
  operatorPosition: number;
  operatorLength: number;
  value: Node;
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

export type CallResolution = {
  functionId: `fn:${number}`;
  type: "PLAIN" | "SCOPED" | "METHOD";
  emittedName: string;
};

export type CallExpressionNode = {
  type: "CALL_EXPRESSION";
  callee: Node;
  args: Node[];
  position: number;
  length: number;
  resolution?: CallResolution;
};

export type ScopedAccessExpressionNode = {
  type: "SCOPED_ACCESS_EXPRESSION";
  object: Node;
  member: string;
  memberPosition: number;
  memberLength: number;
};

export type MemberAccessExpressionNode = {
  type: "MEMBER_ACCESS_EXPRESSION";
  object: Node;
  member: string;
  memberPosition: number;
  memberLength: number;
};

export type StructLiteralExpressionNode = {
  type: "STRUCT_LITERAL_EXPRESSION";
  typeName: string;
  typeNamePosition: number;
  typeNameLength: number;
  fields: StructLiteralFieldNode[];
};

export type StructLiteralFieldNode = {
  type: "STRUCT_LITERAL_FIELD";
  name: string;
  namePosition: number;
  nameLength: number;
  value: Node;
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

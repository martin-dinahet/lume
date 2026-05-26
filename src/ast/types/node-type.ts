export type NodeType =
  // Statements
  | "PROGRAM"
  | "FN_DECLARATION"
  | "RETURN_STATEMENT"
  | "EXPRESSION_STATEMENT"

  // Expressions
  | "CALL_EXPRESSION"
  | "BINARY_EXPRESSION"
  | "IDENTIFIER"
  | "NUMBER_LITERAL"
  | "STRING_LITERAL";

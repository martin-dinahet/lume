export type TokenType =
  // Keywords
  | "LET_KEYWORD"
  | "FN_KEYWORD"
  | "IF_KEYWORD"
  | "ELSE_KEYWORD"
  | "RETURN_KEYWORD"

  // Literals
  | "NUMBER_LITERAL"
  | "STRING_LITERAL"
  | "IDENTIFIER"

  // Arithmetic
  | "ADD_SYMBOL"
  | "SUB_SYMBOL"
  | "MUL_SYMBOL"
  | "DIV_SYMBOL"
  | "MOD_SYMBOL"
  | "POW_SYMBOL"

  // Increment / Decrement
  | "INC_SYMBOL"
  | "DEC_SYMBOL"

  // Assignment
  | "ASSIGN_SYMBOL"
  | "ADD_ASSIGN_SYMBOL"
  | "SUB_ASSIGN_SYMBOL"
  | "MUL_ASSIGN_SYMBOL"
  | "DIV_ASSIGN_SYMBOL"
  | "MOD_ASSIGN_SYMBOL"

  // Comparison
  | "EQ_SYMBOL"
  | "NEQ_SYMBOL"
  | "LT_SYMBOL"
  | "GT_SYMBOL"
  | "LTE_SYMBOL"
  | "GTE_SYMBOL"

  // Logical
  | "AND_SYMBOL"
  | "OR_SYMBOL"
  | "NOT_SYMBOL"

  // Bitwise
  | "BIT_AND_SYMBOL"
  | "BIT_OR_SYMBOL"
  | "BIT_XOR_SYMBOL"
  | "BIT_NOT_SYMBOL"
  | "LSHIFT_SYMBOL"
  | "RSHIFT_SYMBOL"

  // Delimiters
  | "LPAREN_SYMBOL"
  | "RPAREN_SYMBOL"
  | "LBRACE_SYMBOL"
  | "RBRACE_SYMBOL"
  | "LBRACKET_SYMBOL"
  | "RBRACKET_SYMBOL"

  // Punctuation
  | "SEMICOLON_SYMBOL"
  | "COLON_SYMBOL"
  | "COMMA_SYMBOL"
  | "DOT_SYMBOL"
  | "SPREAD_SYMBOL"
  | "ARROW_SYMBOL"
  | "THIN_ARROW_SYMBOL"
  | "QUESTION_SYMBOL"
  | "AT_SYMBOL"
  | "HASH_SYMBOL";

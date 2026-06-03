export type ParserError =
  | { type: "UNEXPECTED_TOKEN"; expected: string; got: string; position: number; length: number }
  | { type: "UNEXPECTED_EOF"; expected: string; position: number };

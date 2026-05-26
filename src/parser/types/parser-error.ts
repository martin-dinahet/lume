export type ParserError =
  | { type: "UNEXPECTED_TOKEN"; expected: string; got: string; position: number }
  | { type: "UNEXPECTED_EOF" };

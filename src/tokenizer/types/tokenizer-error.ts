export type TokenizerError = UnexpectedCharacterError;

export type UnexpectedCharacterError = {
  type: "UNEXPECTED_CHARACTER";
  input: string;
  position: number;
};

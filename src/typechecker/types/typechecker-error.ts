export type TypecheckerError =
  | { type: "EXPECTED_PROGRAM"; got: string }
  | {
      type: "DUPLICATE_LOCAL";
      name: string;
      position: number;
      length: number;
      previousPosition: number;
      previousLength: number;
    }
  | { type: "UNKNOWN_IDENTIFIER"; name: string; position: number; length: number };

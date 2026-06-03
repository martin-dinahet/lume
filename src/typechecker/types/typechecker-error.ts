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
  | { type: "UNKNOWN_IDENTIFIER"; name: string; position: number; length: number }
  | { type: "UNKNOWN_TYPE"; name: string; position: number; length: number }
  | {
      type: "TYPE_MISMATCH";
      expected: string;
      got: string;
      position: number;
      length: number;
    };

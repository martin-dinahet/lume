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
  | {
      type: "DUPLICATE_TYPE";
      name: string;
      position: number;
      length: number;
      previousPosition: number;
      previousLength: number;
    }
  | {
      type: "DUPLICATE_FIELD";
      name: string;
      position: number;
      length: number;
      previousPosition: number;
      previousLength: number;
    }
  | {
      type: "DUPLICATE_FUNCTION";
      name: string;
      position: number;
      length: number;
      previousPosition: number;
      previousLength: number;
    }
  | { type: "UNKNOWN_IDENTIFIER"; name: string; position: number; length: number }
  | { type: "UNKNOWN_TYPE"; name: string; position: number; length: number }
  | { type: "UNKNOWN_FIELD"; field: string; receiver: string; position: number; length: number }
  | { type: "UNKNOWN_FUNCTION"; name: string; position: number; length: number }
  | { type: "INVALID_CALL_TARGET"; position: number; length: number }
  | { type: "WRONG_ARGUMENT_COUNT"; name: string; expected: number; got: number; position: number; length: number }
  | { type: "INVALID_RECEIVER"; receiver: string; position: number; length: number }
  | { type: "RETURN_OUTSIDE_FUNCTION"; position: number; length: number }
  | { type: "MISSING_RETURN_VALUE"; expected: string; position: number; length: number }
  | { type: "UNEXPECTED_RETURN_VALUE"; position: number; length: number }
  | { type: "MISSING_STRUCT_FIELD"; name: string; structName: string; position: number; length: number }
  | { type: "DUPLICATE_STRUCT_FIELD"; name: string; position: number; length: number }
  | {
      type: "TYPE_MISMATCH";
      expected: string;
      got: string;
      position: number;
      length: number;
    };

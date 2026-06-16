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
  | {
      type: "UNKNOWN_FUNCTION";
      name: string;
      kind: "plain" | "scoped" | "method";
      receiver?: string;
      position: number;
      length: number;
    }
  | { type: "INVALID_CALL_TARGET"; position: number; length: number }
  | {
      type: "WRONG_ARGUMENT_COUNT";
      name: string;
      expected: number;
      got: number;
      position: number;
      length: number;
      declarationPosition: number;
      declarationLength: number;
    }
  | { type: "INVALID_RECEIVER"; receiver: string; position: number; length: number }
  | { type: "RETURN_OUTSIDE_FUNCTION"; position: number; length: number }
  | {
      type: "MISSING_RETURN_VALUE";
      functionName: string;
      expected: string;
      position: number;
      length: number;
      declarationPosition: number;
      declarationLength: number;
    }
  | {
      type: "UNEXPECTED_RETURN_VALUE";
      functionName: string;
      expected: string;
      position: number;
      length: number;
      declarationPosition: number;
      declarationLength: number;
    }
  | {
      type: "MISSING_STRUCT_FIELD";
      name: string;
      structName: string;
      position: number;
      length: number;
      declarationPosition: number;
      declarationLength: number;
    }
  | { type: "DUPLICATE_STRUCT_FIELD"; name: string; position: number; length: number }
  | {
      type: "RETURN_TYPE_MISMATCH";
      functionName: string;
      expected: string;
      got: string;
      position: number;
      length: number;
      declarationPosition: number;
      declarationLength: number;
    }
  | {
      type: "VARIABLE_TYPE_MISMATCH";
      name: string;
      expected: string;
      got: string;
      position: number;
      length: number;
      annotationPosition: number;
      annotationLength: number;
    }
  | {
      type: "ASSIGNMENT_TYPE_MISMATCH";
      target: string;
      expected: string;
      got: string;
      position: number;
      length: number;
      declarationPosition: number;
      declarationLength: number;
    }
  | {
      type: "ARGUMENT_TYPE_MISMATCH";
      functionName: string;
      argumentIndex: number;
      parameterName: string;
      expected: string;
      got: string;
      position: number;
      length: number;
      parameterPosition: number;
      parameterLength: number;
    }
  | {
      type: "FIELD_TYPE_MISMATCH";
      structName: string;
      fieldName: string;
      expected: string;
      got: string;
      position: number;
      length: number;
      fieldPosition: number;
      fieldLength: number;
    }
  | {
      type: "CONDITION_TYPE_MISMATCH";
      construct: "if";
      expected: string;
      got: string;
      position: number;
      length: number;
    }
  | {
      type: "OPERATOR_TYPE_MISMATCH";
      operator: string;
      side: "left" | "right" | "operand";
      expected: string;
      got: string;
      position: number;
      length: number;
    }
  | {
      type: "TYPE_MISMATCH";
      expected: string;
      got: string;
      position: number;
      length: number;
    };

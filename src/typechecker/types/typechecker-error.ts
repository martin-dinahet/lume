export type TypecheckerError =
  | { type: "EXPECTED_PROGRAM"; got: string }
  | { type: "DUPLICATE_FUNCTION"; name: string }
  | { type: "RESERVED_NATIVE_NAME"; name: string }
  | { type: "DUPLICATE_PARAMETER"; functionName: string; parameterName: string }
  | { type: "UNSUPPORTED_RETURN_TYPE"; functionName: string; returnType: string }
  | { type: "UNSUPPORTED_PARAMETER_TYPE"; functionName: string; parameterName: string; parameterType: string }
  | { type: "TOP_LEVEL_STATEMENT"; got: string }
  | { type: "MISSING_MAIN_FUNCTION" }
  | { type: "INVALID_MAIN_SIGNATURE"; reason: string }
  | { type: "MISSING_RETURN"; functionName: string; expected: string }
  | { type: "RETURN_OUTSIDE_FUNCTION" }
  | { type: "RETURN_TYPE_MISMATCH"; functionName: string; expected: string; got: string }
  | { type: "ARGUMENT_TYPE_MISMATCH"; functionName: string; parameterName: string; expected: string; got: string }
  | { type: "INVALID_FUNCTION_SIGNATURE"; functionName: string; parameterName: string }
  | { type: "UNKNOWN_IDENTIFIER"; name: string }
  | { type: "UNKNOWN_FUNCTION"; name: string }
  | { type: "ARGUMENT_COUNT_MISMATCH"; functionName: string; expected: number; got: number }
  | { type: "INVALID_BINARY_OPERANDS"; operator: string; left: string; right: string };

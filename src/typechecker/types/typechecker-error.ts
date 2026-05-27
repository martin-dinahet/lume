export type TypecheckerError =
  | { type: "EXPECTED_PROGRAM"; got: string }
  | { type: "DUPLICATE_FUNCTION"; name: string }
  | { type: "RESERVED_NATIVE_NAME"; name: string }
  | { type: "DUPLICATE_STRUCT"; name: string }
  | { type: "DUPLICATE_ENUM"; name: string }
  | { type: "DUPLICATE_STRUCT_FIELD"; structName: string; fieldName: string }
  | { type: "DUPLICATE_ENUM_VARIANT"; enumName: string; variantName: string }
  | { type: "UNKNOWN_ENUM_VARIANT"; enumName: string; variantName: string }
  | { type: "UNKNOWN_STRUCT"; name: string }
  | { type: "UNKNOWN_FIELD"; structName: string; fieldName: string }
  | { type: "DUPLICATE_STRUCT_LITERAL_FIELD"; structName: string; fieldName: string }
  | { type: "MISSING_STRUCT_LITERAL_FIELD"; structName: string; fieldName: string }
  | { type: "EXTRA_STRUCT_LITERAL_FIELD"; structName: string; fieldName: string }
  | { type: "STRUCT_LITERAL_FIELD_TYPE_MISMATCH"; structName: string; fieldName: string; expected: string; got: string }
  | { type: "UNKNOWN_TRAIT"; name: string }
  | { type: "DUPLICATE_IMPL"; traitName: string; targetType: string }
  | { type: "DUPLICATE_METHOD"; typeName: string; methodName: string }
  | { type: "INVALID_METHOD_RECEIVER"; typeName: string; methodName: string }
  | { type: "INVALID_IMPL_TARGET"; traitName: string; targetType: string }
  | { type: "UNSUPPORTED_FIELD_TYPE"; structName: string; fieldName: string; fieldType: string }
  | { type: "DUPLICATE_PARAMETER"; functionName: string; parameterName: string }
  | { type: "DUPLICATE_LOCAL"; name: string }
  | { type: "UNSUPPORTED_RETURN_TYPE"; functionName: string; returnType: string }
  | { type: "UNSUPPORTED_PARAMETER_TYPE"; functionName: string; parameterName: string; parameterType: string }
  | { type: "TOP_LEVEL_STATEMENT"; got: string }
  | { type: "MISSING_MAIN_FUNCTION" }
  | { type: "INVALID_MAIN_SIGNATURE"; reason: string }
  | { type: "INVALID_ERROR_TYPE"; functionName: string; errorType: string }
  | { type: "MISSING_RETURN"; functionName: string; expected: string }
  | { type: "RETURN_OUTSIDE_FUNCTION" }
  | { type: "RETURN_TYPE_MISMATCH"; functionName: string; expected: string; got: string }
  | { type: "EXPECTED_RESULT_RETURN"; functionName: string; expected: string; got: string }
  | { type: "EXPECTED_OPTION_RETURN"; functionName: string; expected: string; got: string }
  | { type: "NONE_OUTSIDE_OPTION" }
  | { type: "MATCH_NON_OPTION"; got: string }
  | { type: "DUPLICATE_MATCH_ARM"; pattern: string }
  | { type: "MISSING_MATCH_ARM"; pattern: string }
  | { type: "ARGUMENT_TYPE_MISMATCH"; functionName: string; parameterName: string; expected: string; got: string }
  | { type: "INVALID_FUNCTION_SIGNATURE"; functionName: string; parameterName: string }
  | { type: "UNKNOWN_IDENTIFIER"; name: string }
  | { type: "UNKNOWN_FUNCTION"; name: string }
  | { type: "UNKNOWN_STATIC_MEMBER"; namespace: string; memberName: string }
  | { type: "UNKNOWN_METHOD"; receiverType: string; methodName: string }
  | { type: "MATCH_NON_ENUM"; got: string }
  | { type: "PROPAGATE_OUTSIDE_FALLIBLE_FUNCTION" }
  | { type: "PROPAGATE_NON_RESULT"; got: string }
  | { type: "PROPAGATE_ERROR_TYPE_MISMATCH"; expected: string; got: string }
  | { type: "ARGUMENT_COUNT_MISMATCH"; functionName: string; expected: number; got: number }
  | { type: "INVALID_BINARY_OPERANDS"; operator: string; left: string; right: string };

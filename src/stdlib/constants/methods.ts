import { BOOLEAN_TYPE, NUMBER_TYPE, STRING_TYPE } from "../../ast";
import type { StdlibMethod } from "../types/stdlib-method";

export const STDLIB_METHODS: StdlibMethod[] = [
  {
    receiverType: STRING_TYPE,
    name: "length",
    qualifiedName: "String.length",
    params: [],
    returnType: NUMBER_TYPE,
    nativeName: "__ls_string_length",
    runtimeSource: `function __ls_string_length(value) {
  return value.length;
}`,
  },
  {
    receiverType: STRING_TYPE,
    name: "is_empty",
    qualifiedName: "String.is_empty",
    params: [],
    returnType: BOOLEAN_TYPE,
    nativeName: "__ls_string_is_empty",
    runtimeSource: `function __ls_string_is_empty(value) {
  return value.length === 0;
}`,
  },
  {
    receiverGenericName: "Result",
    name: "is_ok",
    qualifiedName: "Result.is_ok",
    params: [],
    returnType: BOOLEAN_TYPE,
    nativeName: "__ls_result_is_ok",
    runtimeSource: `function __ls_result_is_ok(value) {
  return value.is_ok();
}`,
  },
  {
    receiverGenericName: "Result",
    name: "is_err",
    qualifiedName: "Result.is_err",
    params: [],
    returnType: BOOLEAN_TYPE,
    nativeName: "__ls_result_is_err",
    runtimeSource: `function __ls_result_is_err(value) {
  return value.is_err();
}`,
  },
  {
    receiverGenericName: "Result",
    name: "unwrap",
    qualifiedName: "Result.unwrap",
    params: [],
    returnType: NUMBER_TYPE,
    nativeName: "__ls_result_unwrap",
    runtimeSource: `function __ls_result_unwrap(value) {
  return value.unwrap();
}`,
  },
  {
    receiverGenericName: "Result",
    name: "unwrap_or",
    qualifiedName: "Result.unwrap_or",
    params: [],
    returnType: NUMBER_TYPE,
    nativeName: "__ls_result_unwrap_or",
    runtimeSource: `function __ls_result_unwrap_or(value, fallback) {
  return value.unwrap_or(fallback);
}`,
  },
  {
    receiverGenericName: "Option",
    name: "is_some",
    qualifiedName: "Option.is_some",
    params: [],
    returnType: BOOLEAN_TYPE,
    nativeName: "__ls_option_is_some",
    runtimeSource: `function __ls_option_is_some(value) {
  return value.is_some();
}`,
  },
  {
    receiverGenericName: "Option",
    name: "is_none",
    qualifiedName: "Option.is_none",
    params: [],
    returnType: BOOLEAN_TYPE,
    nativeName: "__ls_option_is_none",
    runtimeSource: `function __ls_option_is_none(value) {
  return value.is_none();
}`,
  },
  {
    receiverGenericName: "Option",
    name: "unwrap",
    qualifiedName: "Option.unwrap",
    params: [],
    returnType: NUMBER_TYPE,
    nativeName: "__ls_option_unwrap",
    runtimeSource: `function __ls_option_unwrap(value) {
  return value.unwrap();
}`,
  },
  {
    receiverGenericName: "Option",
    name: "unwrap_or",
    qualifiedName: "Option.unwrap_or",
    params: [],
    returnType: NUMBER_TYPE,
    nativeName: "__ls_option_unwrap_or",
    runtimeSource: `function __ls_option_unwrap_or(value, fallback) {
  return value.unwrap_or(fallback);
}`,
  },
];

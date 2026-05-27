import type { PrimitiveTypeName, TypeReference } from "../types/type-reference";

export const STRING_TYPE: TypeReference = { type: "PRIMITIVE_TYPE", name: "String" };
export const NUMBER_TYPE: TypeReference = { type: "PRIMITIVE_TYPE", name: "Number" };
export const BOOLEAN_TYPE: TypeReference = { type: "PRIMITIVE_TYPE", name: "Boolean" };
export const VOID_TYPE: TypeReference = { type: "PRIMITIVE_TYPE", name: "Void" };
export const PRINT_ERROR_TYPE: TypeReference = { type: "PRIMITIVE_TYPE", name: "PrintError" };
export const ERROR_TYPE: TypeReference = { type: "NAMED_TYPE", name: "Error" };

export const PRIMITIVE_TYPE_NAMES = new Set<PrimitiveTypeName>(["String", "Number", "Boolean", "Void", "PrintError"]);

export function resultType(okType: TypeReference, errorType: TypeReference): TypeReference {
  return { type: "GENERIC_TYPE", name: "Result", args: [okType, errorType] };
}

export function optionType(valueType: TypeReference): TypeReference {
  return { type: "GENERIC_TYPE", name: "Option", args: [valueType] };
}

export function namedType(name: string): TypeReference {
  return { type: "NAMED_TYPE", name };
}

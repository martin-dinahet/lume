export {
  BOOLEAN_TYPE,
  NUMBER_TYPE,
  PRIMITIVE_TYPE_NAMES,
  PRINT_ERROR_TYPE,
  STRING_TYPE,
  VOID_TYPE,
  resultType,
} from "./constants/types";
export { formatType, isKnownType, isTypeAssignable, isTypeEqual, isVoidType } from "./lib/types";
export type { FnParam, Node } from "./types/node";
export type { NodeType } from "./types/node-type";
export type {
  GenericTypeReference,
  PrimitiveTypeName,
  PrimitiveTypeReference,
  TypeReference,
} from "./types/type-reference";

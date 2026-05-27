export {
  BOOLEAN_TYPE,
  ERROR_TYPE,
  NUMBER_TYPE,
  PRIMITIVE_TYPE_NAMES,
  PRINT_ERROR_TYPE,
  STRING_TYPE,
  VOID_TYPE,
  namedType,
  optionType,
  resultType,
} from "./constants/types";
export { formatType, isKnownType, isTypeAssignable, isTypeEqual, isVoidType } from "./lib/types";
export type {
  EnumVariant,
  FnParam,
  ImplMethod,
  MatchArm,
  MatchExpressionArm,
  Node,
  StructField,
  StructLiteralField,
} from "./types/node";
export type { NodeType } from "./types/node-type";
export type {
  GenericTypeReference,
  NamedTypeReference,
  PrimitiveTypeName,
  PrimitiveTypeReference,
  TypeReference,
} from "./types/type-reference";

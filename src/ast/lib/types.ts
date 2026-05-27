import { PRIMITIVE_TYPE_NAMES } from "../constants/types";
import type { TypeReference } from "../types/type-reference";

export function isKnownType(typeReference: TypeReference, knownNamedTypes = new Set<string>()): boolean {
  if (typeReference.type === "PRIMITIVE_TYPE") return PRIMITIVE_TYPE_NAMES.has(typeReference.name);
  if (typeReference.type === "NAMED_TYPE") return knownNamedTypes.has(typeReference.name);

  if (typeReference.name === "Result" && typeReference.args.length === 2) {
    return typeReference.args.every((arg) => isKnownType(arg, knownNamedTypes));
  }

  if (typeReference.name === "Option" && typeReference.args.length === 1) {
    return typeReference.args.every((arg) => isKnownType(arg, knownNamedTypes));
  }

  return false;
}

export function isVoidType(typeReference: TypeReference): boolean {
  return typeReference.type === "PRIMITIVE_TYPE" && typeReference.name === "Void";
}

export function isTypeAssignable(expected: TypeReference, actual: TypeReference): boolean {
  return isTypeEqual(expected, actual);
}

export function isTypeEqual(left: TypeReference, right: TypeReference): boolean {
  if (left.type !== right.type) return false;

  if (left.type === "PRIMITIVE_TYPE" && right.type === "PRIMITIVE_TYPE") return left.name === right.name;
  if (left.type === "NAMED_TYPE" && right.type === "NAMED_TYPE") return left.name === right.name;

  if (left.type === "GENERIC_TYPE" && right.type === "GENERIC_TYPE") {
    return (
      left.name === right.name &&
      left.args.length === right.args.length &&
      left.args.every((arg, index) => isTypeEqual(arg, right.args[index] as TypeReference))
    );
  }

  return false;
}

export function formatType(typeReference: TypeReference): string {
  if (typeReference.type === "PRIMITIVE_TYPE" || typeReference.type === "NAMED_TYPE") return typeReference.name;

  return `${typeReference.name}<${typeReference.args.map(formatType).join(", ")}>`;
}

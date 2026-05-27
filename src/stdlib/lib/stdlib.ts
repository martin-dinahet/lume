import { STDLIB_FUNCTIONS } from "../constants/functions";
import { STDLIB_METHODS } from "../constants/methods";
import { DISPLAY_TRAIT, TRAIT_IMPLEMENTATIONS } from "../constants/traits";
import type { StdlibFunction } from "../types/stdlib-function";
import type { StdlibMethod } from "../types/stdlib-method";
import type { TraitImplementation, TraitReference } from "../types/trait";
import { isTypeEqual, type TypeReference } from "../../ast";

export function getStdlibFunction(name: string): StdlibFunction | undefined {
  return STDLIB_FUNCTIONS.find((fn) => fn.name === name);
}

export function getStdlibMethod(receiverType: TypeReference, name: string): StdlibMethod | undefined {
  return STDLIB_METHODS.find((method) => {
    if (method.name !== name) return false;
    if (method.receiverType) return isTypeEqual(method.receiverType, receiverType);
    if (method.receiverGenericName && receiverType.type === "GENERIC_TYPE") {
      return method.receiverGenericName === receiverType.name;
    }

    return false;
  });
}

export function getStdlibMethodByName(name: string): StdlibMethod | undefined {
  return STDLIB_METHODS.find((method) => method.name === name);
}

export function doesTypeImplementTrait(
  typeReference: TypeReference,
  trait: TraitReference,
  implementations: TraitImplementation[] = [],
): boolean {
  if (
    trait.qualifiedName === DISPLAY_TRAIT.qualifiedName &&
    typeReference.type === "GENERIC_TYPE" &&
    typeReference.name === "Option" &&
    typeReference.args.length === 1
  ) {
    return doesTypeImplementTrait(typeReference.args[0] as TypeReference, trait, implementations);
  }

  if (
    trait.qualifiedName === DISPLAY_TRAIT.qualifiedName &&
    typeReference.type === "GENERIC_TYPE" &&
    typeReference.name === "Result" &&
    typeReference.args.length === 2
  ) {
    return (
      doesTypeImplementTrait(typeReference.args[0] as TypeReference, trait, implementations) &&
      doesTypeImplementTrait(typeReference.args[1] as TypeReference, trait, implementations)
    );
  }

  return [...TRAIT_IMPLEMENTATIONS, ...implementations].some(
    (implementation) =>
      implementation.trait.qualifiedName === trait.qualifiedName &&
      isTypeEqual(implementation.targetType, typeReference),
  );
}

import { STDLIB_FUNCTIONS } from "../constants/functions";
import { TRAIT_IMPLEMENTATIONS } from "../constants/traits";
import type { StdlibFunction } from "../types/stdlib-function";
import type { TraitReference } from "../types/trait";
import { isTypeEqual, type TypeReference } from "../../ast";

export function getStdlibFunction(name: string): StdlibFunction | undefined {
  return STDLIB_FUNCTIONS.find((fn) => fn.name === name);
}

export function doesTypeImplementTrait(typeReference: TypeReference, trait: TraitReference): boolean {
  return TRAIT_IMPLEMENTATIONS.some(
    (implementation) =>
      implementation.trait.qualifiedName === trait.qualifiedName &&
      isTypeEqual(implementation.targetType, typeReference),
  );
}

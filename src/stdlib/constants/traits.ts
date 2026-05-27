import { BOOLEAN_TYPE, NUMBER_TYPE, PRINT_ERROR_TYPE, STRING_TYPE } from "../../ast";
import { LITESCRIPT_STD_NAMESPACE } from "./namespaces";
import type { TraitImplementation, TraitReference } from "../types/trait";

export const DISPLAY_TRAIT: TraitReference = {
  namespace: LITESCRIPT_STD_NAMESPACE,
  name: "Display",
  qualifiedName: `${LITESCRIPT_STD_NAMESPACE}.Display`,
};

export const ERROR_TRAIT: TraitReference = {
  namespace: LITESCRIPT_STD_NAMESPACE,
  name: "Error",
  qualifiedName: `${LITESCRIPT_STD_NAMESPACE}.Error`,
};

export const TRAIT_IMPLEMENTATIONS: TraitImplementation[] = [
  { trait: DISPLAY_TRAIT, targetType: STRING_TYPE },
  { trait: DISPLAY_TRAIT, targetType: NUMBER_TYPE },
  { trait: DISPLAY_TRAIT, targetType: BOOLEAN_TYPE },
  { trait: ERROR_TRAIT, targetType: PRINT_ERROR_TYPE },
];

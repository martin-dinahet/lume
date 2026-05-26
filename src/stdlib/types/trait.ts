import type { TypeReference } from "../../ast";

export type TraitReference = {
  namespace: string;
  name: string;
  qualifiedName: string;
};

export type TraitImplementation = {
  trait: TraitReference;
  targetType: TypeReference;
};

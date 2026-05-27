import type { TypeReference } from "../../ast";
import type { TraitReference } from "../../stdlib";

export type FunctionParamSignature = {
  name: string;
  valueType?: TypeReference;
  trait?: TraitReference;
  variadic?: boolean;
  minCount?: number;
};

export type FunctionSignature = {
  name: string;
  qualifiedName: string;
  params: FunctionParamSignature[];
  returnType: TypeReference;
  errorType?: TypeReference;
  optionType?: TypeReference;
  kind: "native" | "user" | "method";
};

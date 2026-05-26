import type { TypeReference } from "../../ast";
import type { TraitReference } from "./trait";

export type StdlibFunctionParam = {
  name: string;
  valueType?: TypeReference;
  trait?: TraitReference;
  variadic?: boolean;
  minCount?: number;
};

export type StdlibFunction = {
  namespace: string;
  name: string;
  qualifiedName: string;
  params: StdlibFunctionParam[];
  returnType: TypeReference;
  nativeName: string;
  runtimeSource: string;
};

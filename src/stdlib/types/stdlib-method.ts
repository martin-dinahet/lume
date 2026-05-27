import type { TypeReference } from "../../ast";
import type { StdlibFunctionParam } from "./stdlib-function";

export type StdlibMethod = {
  receiverType?: TypeReference;
  receiverGenericName?: "Result" | "Option";
  name: string;
  qualifiedName: string;
  params: StdlibFunctionParam[];
  returnType: TypeReference;
  nativeName: string;
  runtimeSource: string;
};

import { PRINT_ERROR_TYPE, VOID_TYPE, resultType } from "../../ast";
import { LITESCRIPT_STD_NAMESPACE } from "./namespaces";
import { DISPLAY_TRAIT } from "./traits";
import type { StdlibFunction } from "../types/stdlib-function";

export const STDLIB_FUNCTIONS: StdlibFunction[] = [
  {
    namespace: LITESCRIPT_STD_NAMESPACE,
    name: "print",
    qualifiedName: `${LITESCRIPT_STD_NAMESPACE}.print`,
    params: [{ name: "values", trait: DISPLAY_TRAIT, variadic: true, minCount: 1 }],
    returnType: resultType(VOID_TYPE, PRINT_ERROR_TYPE),
    nativeName: "__ls_std_print",
    runtimeSource: `function __ls_std_print(...values) {
  console.log(...values.map(__ls_display));
  return __ls_ok(undefined);
}`,
  },
];

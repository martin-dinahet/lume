export { LITESCRIPT_NAMESPACE, LITESCRIPT_STD_NAMESPACE } from "./constants/namespaces";
export { STDLIB_FUNCTIONS } from "./constants/functions";
export { RESULT_RUNTIME_SOURCE } from "./constants/runtime";
export { DISPLAY_TRAIT, TRAIT_IMPLEMENTATIONS } from "./constants/traits";
export { doesTypeImplementTrait, getStdlibFunction } from "./lib/stdlib";
export type { StdlibFunction, StdlibFunctionParam } from "./types/stdlib-function";
export type { TraitImplementation, TraitReference } from "./types/trait";

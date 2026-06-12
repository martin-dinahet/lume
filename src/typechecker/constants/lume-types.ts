import type { LumeType } from "../types/lume-type";

export const NUMBER_TYPE: LumeType = { kind: "struct", name: "Number" };
export const STRING_TYPE: LumeType = { kind: "struct", name: "String" };
export const BOOLEAN_TYPE: LumeType = { kind: "struct", name: "Boolean" };
export const VOID_TYPE: LumeType = { kind: "struct", name: "Void" };

export const LUME_TYPES = new Map<string, LumeType>([
  [NUMBER_TYPE.name, NUMBER_TYPE],
  [STRING_TYPE.name, STRING_TYPE],
  [BOOLEAN_TYPE.name, BOOLEAN_TYPE],
  [VOID_TYPE.name, VOID_TYPE],
]);

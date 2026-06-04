import type { LumeType } from "../types/lume-type";
import type { TypeDefinition } from "../types/type-definition";

export const NUMBER_TYPE: LumeType = { kind: "struct", name: "Number" };
export const STRING_TYPE: LumeType = { kind: "struct", name: "String" };
export const BOOLEAN_TYPE: LumeType = { kind: "struct", name: "Boolean" };

export const NATIVE_TYPE_DEFINITIONS: TypeDefinition[] = [
  { kind: "native_struct", name: NUMBER_TYPE.name, methods: [] },
  { kind: "native_struct", name: STRING_TYPE.name, methods: [] },
  { kind: "native_struct", name: BOOLEAN_TYPE.name, methods: [] },
];

export const LUME_TYPES = new Map<string, LumeType>(
  NATIVE_TYPE_DEFINITIONS.map((definition) => [
    definition.name,
    { kind: "struct", name: definition.name },
  ]),
);

export const SUPPORTED_TYPE_NAMES = NATIVE_TYPE_DEFINITIONS.map((definition) => definition.name);

import type { LiteType } from "../types/lite-type";

export const NUM_TYPE: LiteType = { kind: "num" };
export const STR_TYPE: LiteType = { kind: "str" };

export const LITE_TYPES = new Map<string, LiteType>([
  [NUM_TYPE.kind, NUM_TYPE],
  [STR_TYPE.kind, STR_TYPE],
]);

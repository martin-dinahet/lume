export type LumeType =
  | { kind: "named"; name: string }
  | { kind: "option"; inner: LumeType }
  | { kind: "result"; inner: LumeType; error: LumeType };

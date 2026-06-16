export type TypeAnnotation = {
  name: string;
  position: number;
  length: number;
};

export type ReturnType =
  | { kind: "Plain"; inner: TypeAnnotation }
  | { kind: "Option"; inner: TypeAnnotation }
  | { kind: "Result"; inner: TypeAnnotation; error: TypeAnnotation };

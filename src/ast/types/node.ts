import type { TypeReference } from "./type-reference";

export type FnParam = {
  name: string;
  valueType: TypeReference;
};

export type StructField = {
  name: string;
  valueType: TypeReference;
};

export type StructLiteralField = {
  name: string;
  value: Node;
};

export type EnumVariant = {
  name: string;
  payloadType?: TypeReference;
};

export type MatchArm = {
  pattern:
    | { type: "NONE_PATTERN" }
    | { type: "BINDING_PATTERN"; name: string }
    | { type: "ENUM_VARIANT_PATTERN"; variant: string; binding?: string };
  body: Node[];
};

export type MatchExpressionArm = {
  pattern: MatchArm["pattern"];
  value: Node;
};

export type ImplMethod = {
  name: string;
  isStatic: boolean;
  params: FnParam[];
  returnType: TypeReference;
  errorType?: TypeReference;
  optionType?: TypeReference;
  body: Node[];
};

export type Node =
  | { type: "PROGRAM"; body: Node[] }
  | {
      type: "FN_DECLARATION";
      name: string;
      params: FnParam[];
      returnType: TypeReference;
      errorType?: TypeReference;
      optionType?: TypeReference;
      body: Node[];
    }
  | { type: "STRUCT_DECLARATION"; name: string; fields: StructField[] }
  | { type: "ENUM_DECLARATION"; name: string; variants: EnumVariant[] }
  | { type: "IMPL_DECLARATION"; traitName: string; targetType: TypeReference }
  | { type: "IMPL_BLOCK"; targetType: TypeReference; methods: ImplMethod[] }
  | {
      type: "RETURN_STATEMENT";
      value: Node;
    }
  | { type: "VARIABLE_DECLARATION"; kind: "let" | "const"; name: string; value: Node }
  | { type: "IF_STATEMENT"; condition: Node; thenBody: Node[]; elseBody?: Node[] }
  | { type: "MATCH_STATEMENT"; value: Node; arms: MatchArm[] }
  | { type: "EXPRESSION_STATEMENT"; value: Node }
  | { type: "CALL_EXPRESSION"; callee: string; args: Node[] }
  | { type: "STATIC_CALL_EXPRESSION"; namespace: string; member: string; args: Node[]; nativeName?: string }
  | { type: "ENUM_VARIANT_EXPRESSION"; enumName: string; variant: string; value?: Node }
  | { type: "METHOD_CALL_EXPRESSION"; receiver: Node; method: string; args: Node[]; nativeName?: string }
  | { type: "FIELD_ACCESS_EXPRESSION"; receiver: Node; field: string }
  | { type: "STRUCT_LITERAL"; name: string; fields: StructLiteralField[] }
  | { type: "MATCH_EXPRESSION"; value: Node; arms: MatchExpressionArm[] }
  | { type: "PROPAGATE_EXPRESSION"; value: Node }
  | { type: "BINARY_EXPRESSION"; left: Node; operator: string; right: Node }
  | { type: "IDENTIFIER"; name: string }
  | { type: "OK_LITERAL"; value: Node }
  | { type: "ERR_LITERAL"; value: Node }
  | { type: "SOME_LITERAL"; value: Node }
  | { type: "NONE_LITERAL" }
  | { type: "NUMBER_LITERAL"; value: number }
  | { type: "STRING_LITERAL"; value: string };

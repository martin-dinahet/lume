export type PrimitiveTypeName = "String" | "Number" | "Boolean" | "Void" | "PrintError";

export type PrimitiveTypeReference = {
  type: "PRIMITIVE_TYPE";
  name: PrimitiveTypeName;
};

export type GenericTypeReference = {
  type: "GENERIC_TYPE";
  name: "Result" | "Option";
  args: TypeReference[];
};

export type NamedTypeReference = {
  type: "NAMED_TYPE";
  name: string;
};

export type TypeReference = PrimitiveTypeReference | GenericTypeReference | NamedTypeReference;

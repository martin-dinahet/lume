export type PrimitiveTypeName = "String" | "Number" | "Boolean" | "Void" | "PrintError";

export type PrimitiveTypeReference = {
  type: "PRIMITIVE_TYPE";
  name: PrimitiveTypeName;
};

export type GenericTypeReference = {
  type: "GENERIC_TYPE";
  name: "Result";
  args: TypeReference[];
};

export type TypeReference = PrimitiveTypeReference | GenericTypeReference;

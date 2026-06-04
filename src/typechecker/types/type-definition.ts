export type NativeMethodDefinition = {
  name: string;
};

export type TypeDefinition = {
  kind: "native_struct";
  name: string;
  methods: NativeMethodDefinition[];
};

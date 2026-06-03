import type { TypeAnnotation } from "../../ast";
import type { LiteType } from "./lite-type";

export type LocalBinding = {
  type: LiteType;
  position: number;
  length: number;
  annotation?: TypeAnnotation;
};

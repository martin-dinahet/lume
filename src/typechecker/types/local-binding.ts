import type { TypeAnnotation } from "../../ast";
import type { LumeType } from "./lume-type";

export type LocalBinding = {
  type: LumeType;
  position: number;
  length: number;
  annotation?: TypeAnnotation;
};

import type { ParserError } from "../../parser";
import type { TokenizerError } from "../../tokenizer";
import type { TranspilerError } from "../../transpiler";
import type { TypecheckerError } from "../../typechecker";
import type { CliError } from "./cli-error";
import type { FileError } from "./file-error";

export type CompileError =
  | { stage: "cli"; error: CliError }
  | { stage: "file"; error: FileError }
  | { stage: "tokenizer"; error: TokenizerError }
  | { stage: "parser"; error: ParserError }
  | { stage: "typechecker"; error: TypecheckerError }
  | { stage: "transpiler"; error: TranspilerError };

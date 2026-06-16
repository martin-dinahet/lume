import type { Result } from "@punpun-dev/ts-result";
import { Parser } from "../../parser";
import { Tokenizer } from "../../tokenizer";
import { Transpiler } from "../../transpiler";
import { Typechecker } from "../../typechecker";
import type { CompileError } from "../types/compile-error";

export class Compiler {
  private constructor(private readonly source: string) {}

  static compileToJavascript(source: string): Result<string, CompileError> {
    return new Compiler(source).compileToJavascript();
  }

  private compileToJavascript(): Result<string, CompileError> {
    return Tokenizer.tokenize(this.source)
      .mapError((error): CompileError => ({ stage: "tokenizer", error }))
      .flatMapValue((tokens) =>
        Parser.parse(tokens, this.source.length).mapError((error): CompileError => ({ stage: "parser", error })),
      )
      .flatMapValue((ast) =>
        Typechecker.typecheck(ast).mapError((error): CompileError => ({ stage: "typechecker", error })),
      )
      .flatMapValue((ast) =>
        Transpiler.transpile(ast).mapError((error): CompileError => ({ stage: "transpiler", error })),
      );
  }
}

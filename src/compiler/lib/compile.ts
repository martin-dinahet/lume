import type { Result } from "@punpun-dev/ts-result";
import { parse } from "../../parser";
import { tokenize } from "../../tokenizer";
import { transpile } from "../../transpiler";
import { typecheck } from "../../typechecker";
import type { CompileError } from "../types/compile-error";

export function compileToJavascript(source: string): Result<string, CompileError> {
  return tokenize(source)
    .mapErr((error): CompileError => ({ stage: "tokenizer", error }))
    .flatMap((tokens) => parse(tokens, source.length).mapErr((error): CompileError => ({ stage: "parser", error })))
    .flatMap((ast) => typecheck(ast).mapErr((error): CompileError => ({ stage: "typechecker", error })))
    .flatMap((ast) => transpile(ast).mapErr((error): CompileError => ({ stage: "transpiler", error })));
}

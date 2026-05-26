import { err, ok, Result, type Result as ResultType } from "@punpun-dev/ts-result";
import type { Node } from "./ast";
import type { CompileError } from "./compiler";
import { parse } from "./parser";
import { tokenize, type Token } from "./tokenizer";
import { transpile } from "./transpiler";
import { typecheck } from "./typechecker";

async function readSource(path: string): Promise<ResultType<string, CompileError>> {
  const source = await Result.handle(() => Bun.file(path).text());

  return source.mapErr(
    (error): CompileError => ({
      stage: "file",
      error: {
        type: "READ_FAILED",
        path,
        message: error instanceof Error ? error.message : String(error),
      },
    }),
  );
}

function tokenizeSource(source: string): ResultType<Token[], CompileError> {
  return tokenize(source).mapErr((error): CompileError => ({ stage: "tokenizer", error }));
}

function parseTokens(tokens: Token[]): ResultType<Node, CompileError> {
  return parse(tokens).mapErr((error): CompileError => ({ stage: "parser", error }));
}

function checkTypes(ast: Node): ResultType<Node, CompileError> {
  return typecheck(ast).mapErr((error): CompileError => ({ stage: "typechecker", error }));
}

function transpileAst(ast: Node): ResultType<string, CompileError> {
  return transpile(ast).mapErr((error): CompileError => ({ stage: "transpiler", error }));
}

function compile(source: string): ResultType<string, CompileError> {
  return tokenizeSource(source).flatMap(parseTokens).flatMap(checkTypes).flatMap(transpileAst);
}

async function run(): Promise<ResultType<void, CompileError>> {
  const inputFile = Bun.argv[2];
  if (!inputFile) return err({ stage: "cli", error: { type: "MISSING_INPUT_FILE" } });

  const source = await readSource(inputFile);
  if (source.isErr()) return err(source.error);
  if (source.isOk())
    return compile(source.value)
      .tap((javascript) => console.log(javascript))
      .map(() => undefined);

  return ok(undefined);
}

function formatError(error: CompileError): string {
  return JSON.stringify(error);
}

const result = await run();

result.match({
  ok: () => ok(undefined),
  err: (error) => {
    console.error(formatError(error));
    process.exitCode = 1;
    return ok(undefined);
  },
});

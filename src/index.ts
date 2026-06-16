import { Result } from "@punpun-dev/ts-result";
import { Compiler, type CompileError } from "./compiler";
import { DiagnosticFormatter } from "./diagnostics";

type RuntimeError = {
  error: CompileError;
  source?: string;
  path?: string;
};

async function readSource(path: string): Promise<Result<string, RuntimeError>> {
  const source = await Result.handle(() => Bun.file(path).text());

  return source.mapError(
    (error): RuntimeError => ({
      error: {
        stage: "file",
        error: {
          type: "READ_FAILED",
          path,
          message: error instanceof Error ? error.message : String(error),
        },
      },
    }),
  );
}

async function run(): Promise<Result<void, RuntimeError>> {
  const inputFile = Bun.argv[2];
  if (!inputFile) return Result.failure({ error: { stage: "cli", error: { type: "MISSING_INPUT_FILE" } } });

  const source = await readSource(inputFile);
  if (source.isFailure()) return Result.failure(source.error);

  const sourceText = source.unwrapOrThrow();
  const javascript = Compiler.compileToJavascript(sourceText);
  if (javascript.isFailure()) return Result.failure({ error: javascript.error, source: sourceText, path: inputFile });

  console.log(javascript.unwrapOrThrow());
  return Result.success(undefined);
}

function formatError(error: RuntimeError): string {
  return DiagnosticFormatter.formatCompileError(error.error, { source: error.source, path: error.path });
}

const result = await run();

result.match({
  success: () => undefined,
  failure: (error) => {
    console.error(formatError(error));
    process.exitCode = 1;
  },
});

import { err, ok, Result, type Result as ResultType } from "@punpun-dev/ts-result";
import { type CompileError, compileToJavascript } from "./compiler";
import { formatCompileError } from "./diagnostics";

type RuntimeError = {
  error: CompileError;
  source?: string;
  path?: string;
};

async function readSource(path: string): Promise<ResultType<string, RuntimeError>> {
  const source = await Result.handle(() => Bun.file(path).text());

  return source.mapErr(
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

async function run(): Promise<ResultType<void, RuntimeError>> {
  const inputFile = Bun.argv[2];
  if (!inputFile) return err({ error: { stage: "cli", error: { type: "MISSING_INPUT_FILE" } } });

  const source = await readSource(inputFile);
  if (source.isErr()) return err(source.error);
  if (source.isOk()) {
    const javascript = compileToJavascript(source.value);
    if (javascript.isErr()) return err({ error: javascript.error, source: source.value, path: inputFile });

    console.log(javascript.unwrap());
    return ok(undefined);
  }

  return ok(undefined);
}

function formatError(error: RuntimeError): string {
  return formatCompileError(error.error, { source: error.source, path: error.path });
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

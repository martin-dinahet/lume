import type { CompileError } from "../../compiler";
import type { DiagnosticRenderOptions } from "../types/diagnostic-render-options";
import { diagnosticFromCompileError } from "./from-compile-error";
import { formatDiagnostic } from "./render";

export function formatCompileError(error: CompileError, options: DiagnosticRenderOptions = {}): string {
  return formatDiagnostic(diagnosticFromCompileError(error), options);
}

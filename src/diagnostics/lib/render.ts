import type { Diagnostic, DiagnosticSpan } from "../types/diagnostic";
import type { DiagnosticRenderOptions } from "../types/diagnostic-render-options";

export function formatDiagnostic(diagnostic: Diagnostic, options: DiagnosticRenderOptions = {}): string {
  const lines = [`${diagnostic.severity}: ${diagnostic.message}`];

  if (options.source !== undefined && diagnostic.primary) {
    lines.push(formatSourceSnippet(options.source, diagnostic.primary, options.path));

    for (const note of diagnostic.notes ?? []) {
      lines.push(formatSourceSnippet(options.source, note, options.path));
    }
  }

  for (const help of diagnostic.help ?? []) {
    lines.push(`help: ${help}`);
  }

  return lines.join("\n");
}

function formatSourceSnippet(source: string, span: DiagnosticSpan, path = "<source>"): string {
  const location = locationForPosition(source, span.position);
  const lineNumberText = String(location.line);
  const gutter = " ".repeat(lineNumberText.length);
  const underlineStart = Math.max(0, Math.min(location.column - 1, location.text.length));
  const underlineLength = Math.max(1, span.length);
  const underline = `${" ".repeat(underlineStart)}${"^".repeat(underlineLength)}${span.label ? ` ${span.label}` : ""}`;

  return [
    ` --> ${path}:${location.line}:${location.column}`,
    `${gutter} |`,
    `${lineNumberText} | ${location.text}`,
    `${gutter} | ${underline}`,
  ].join("\n");
}

function locationForPosition(source: string, position: number): { line: number; column: number; text: string } {
  const safePosition = Math.max(0, Math.min(position, source.length));
  const lines = source.split("\n");
  let offset = 0;

  for (const [index, text] of lines.entries()) {
    const lineLengthWithNewline = text.length + 1;
    if (safePosition < offset + lineLengthWithNewline || index === lines.length - 1) {
      return {
        line: index + 1,
        column: Math.max(1, safePosition - offset + 1),
        text,
      };
    }

    offset += lineLengthWithNewline;
  }

  return { line: 1, column: 1, text: "" };
}

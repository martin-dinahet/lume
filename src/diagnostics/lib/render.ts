import type { Diagnostic, DiagnosticSpan } from "../types/diagnostic";
import type { DiagnosticRenderOptions } from "../types/diagnostic-render-options";

export class DiagnosticRenderer {
  private constructor(
    private readonly diagnostic: Diagnostic,
    private readonly options: DiagnosticRenderOptions,
  ) {}

  static formatDiagnostic(diagnostic: Diagnostic, options: DiagnosticRenderOptions = {}): string {
    return new DiagnosticRenderer(diagnostic, options).formatDiagnostic();
  }

  private formatDiagnostic(): string {
    const lines = [`${this.diagnostic.severity}: ${this.diagnostic.message}`];

    if (this.options.source !== undefined && this.diagnostic.primary) {
      lines.push(this.formatSourceSnippet(this.options.source, this.diagnostic.primary, this.options.path));

      for (const note of this.diagnostic.notes ?? []) {
        lines.push(this.formatSourceSnippet(this.options.source, note, this.options.path));
      }
    }

    for (const help of this.diagnostic.help ?? []) {
      lines.push(`help: ${help}`);
    }

    return lines.join("\n");
  }

  private formatSourceSnippet(source: string, span: DiagnosticSpan, path = "<source>"): string {
    const location = this.locationForPosition(source, span.position);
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

  private locationForPosition(source: string, position: number): { line: number; column: number; text: string } {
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
}

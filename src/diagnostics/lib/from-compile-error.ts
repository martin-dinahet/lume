import type { CompileError } from "../../compiler";
import type { Diagnostic } from "../types/diagnostic";
import type { DiagnosticRenderOptions } from "../types/diagnostic-render-options";
import { DiagnosticRenderer } from "./render";

export class DiagnosticFormatter {
  private constructor(private readonly error: CompileError) {}

  static formatCompileError(error: CompileError, options: DiagnosticRenderOptions = {}): string {
    return DiagnosticFormatter.formatDiagnostic(DiagnosticFormatter.fromCompileError(error), options);
  }

  static fromCompileError(error: CompileError): Diagnostic {
    return new DiagnosticFormatter(error).fromCompileError();
  }

  static formatDiagnostic(diagnostic: Diagnostic, options: DiagnosticRenderOptions = {}): string {
    return DiagnosticRenderer.formatDiagnostic(diagnostic, options);
  }

  private fromCompileError(): Diagnostic {
    const error = this.error;

    switch (error.stage) {
      case "cli":
        return {
          severity: "error",
          message: "missing input file",
        };

      case "file":
        return {
          severity: "error",
          message: `could not read ${error.error.path}: ${error.error.message}`,
        };

      case "tokenizer":
        return {
          severity: "error",
          message: `unexpected character ${JSON.stringify(error.error.input[error.error.position] ?? "")}`,
          primary: { position: error.error.position, length: 1 },
        };

      case "parser":
        if (error.error.type === "UNEXPECTED_EOF") {
          return {
            severity: "error",
            message: `expected ${readableToken(error.error.expected)}, found end of file`,
            primary: { position: error.error.position, length: 1 },
            help: helpForUnexpectedEof(error.error.expected),
          };
        }

        return {
          severity: "error",
          message: `unexpected ${readableToken(error.error.got)}, expected ${readableToken(error.error.expected)}`,
          primary: { position: error.error.position, length: error.error.length },
        };

      case "typechecker":
        switch (error.error.type) {
          case "DUPLICATE_LOCAL":
            return {
              severity: "error",
              message: `the name \`${error.error.name}\` is already defined`,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.previousPosition,
                  length: error.error.previousLength,
                  label: `\`${error.error.name}\` was first defined here`,
                },
              ],
            };

          case "UNKNOWN_IDENTIFIER":
            return {
              severity: "error",
              message: `cannot find \`${error.error.name}\` in this scope`,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "UNKNOWN_TYPE":
            return {
              severity: "error",
              message: `unknown type \`${error.error.name}\``,
              primary: { position: error.error.position, length: error.error.length },
              help: ["supported types: `Number`, `String`, `Boolean`"],
            };

          case "TYPE_MISMATCH":
            return {
              severity: "error",
              message: `expected \`${error.error.expected}\`, got \`${error.error.got}\``,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "EXPECTED_PROGRAM":
            return {
              severity: "error",
              message: `expected a program, got ${error.error.got}`,
            };
        }
        return {
          severity: "error",
          message: "typecheck failed",
        };

      case "transpiler":
        return {
          severity: "error",
          message: `cannot transpile unsupported node ${error.error.nodeType}`,
        };
    }
  }

}

function helpForUnexpectedEof(expected: string): string[] {
  switch (expected) {
    case "SEMICOLON_SYMBOL":
      return ["terminate the assignment with `;`"];
    case "expression":
      return ["add a number, string, boolean, identifier, or parenthesized expression here"];
    case "RPAREN_SYMBOL":
      return ["close the parenthesized expression with `)`"];
    default:
      return [];
  }
}

function readableToken(value: string): string {
  const readableTokens = new Map<string, string>([
    ["ASSIGN_SYMBOL", "`=`"],
    ["LET_KEYWORD", "`let`"],
    ["IF_KEYWORD", "`if`"],
    ["IDENTIFIER", "identifier"],
    ["NUMBER_LITERAL", "number"],
    ["STRING_LITERAL", "string"],
    ["BOOLEAN_LITERAL", "boolean"],
    ["AND_SYMBOL", "`&&`"],
    ["OR_SYMBOL", "`||`"],
    ["EQ_SYMBOL", "`==`"],
    ["NEQ_SYMBOL", "`!=`"],
    ["LTE_SYMBOL", "`<=`"],
    ["GTE_SYMBOL", "`>=`"],
    ["LT_SYMBOL", "`<`"],
    ["GT_SYMBOL", "`>`"],
    ["NOT_SYMBOL", "`!`"],
    ["ADD_SYMBOL", "`+`"],
    ["SUB_SYMBOL", "`-`"],
    ["MUL_SYMBOL", "`*`"],
    ["DIV_SYMBOL", "`/`"],
    ["MOD_SYMBOL", "`%`"],
    ["POW_SYMBOL", "`**`"],
    ["COLON_SYMBOL", "`:`"],
    ["LPAREN_SYMBOL", "`(`"],
    ["RPAREN_SYMBOL", "`)`"],
    ["LBRACE_SYMBOL", "`{`"],
    ["RBRACE_SYMBOL", "`}`"],
    ["SEMICOLON_SYMBOL", "`;`"],
  ]);

  const readable = readableTokens.get(value);
  if (readable) return readable;
  if (value === "expression") return "expression";
  if (value === "statement") return "statement";

  return value
    .replace(/_KEYWORD$/, "")
    .replace(/_SYMBOL$/, "")
    .replace(/_LITERAL$/, " literal")
    .toLowerCase();
}

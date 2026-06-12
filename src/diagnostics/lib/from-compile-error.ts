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

          case "DUPLICATE_TYPE":
            return {
              severity: "error",
              message: `the type \`${error.error.name}\` is already defined`,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.previousPosition,
                  length: error.error.previousLength,
                  label: `\`${error.error.name}\` was first defined here`,
                },
              ],
            };

          case "DUPLICATE_FIELD":
            return {
              severity: "error",
              message: `the field \`${error.error.name}\` is already defined`,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.previousPosition,
                  length: error.error.previousLength,
                  label: `\`${error.error.name}\` was first defined here`,
                },
              ],
            };

          case "DUPLICATE_FUNCTION":
            return {
              severity: "error",
              message: `the function \`${error.error.name}\` is already defined`,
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
              help: ["supported built-in types: `Number`, `String`, `Boolean`, `Void`"],
            };

          case "UNKNOWN_FIELD":
            return {
              severity: "error",
              message: `unknown field \`${error.error.field}\` on \`${error.error.receiver}\``,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "UNKNOWN_FUNCTION":
            return {
              severity: "error",
              message: `unknown function \`${error.error.name}\``,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "INVALID_CALL_TARGET":
            return {
              severity: "error",
              message: "this expression is not callable",
              primary: { position: error.error.position, length: error.error.length },
            };

          case "WRONG_ARGUMENT_COUNT":
            return {
              severity: "error",
              message: `\`${error.error.name}\` expects ${error.error.expected} argument(s), got ${error.error.got}`,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "INVALID_RECEIVER":
            return {
              severity: "error",
              message: `\`${error.error.receiver}\` does not have fields`,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "RETURN_OUTSIDE_FUNCTION":
            return {
              severity: "error",
              message: "`return` can only be used inside a function",
              primary: { position: error.error.position, length: error.error.length },
            };

          case "MISSING_RETURN_VALUE":
            return {
              severity: "error",
              message: `expected a return value of type \`${error.error.expected}\``,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "UNEXPECTED_RETURN_VALUE":
            return {
              severity: "error",
              message: "`Void` functions cannot return a value",
              primary: { position: error.error.position, length: error.error.length },
            };

          case "MISSING_STRUCT_FIELD":
            return {
              severity: "error",
              message: `missing field \`${error.error.name}\` for \`${error.error.structName}\``,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "DUPLICATE_STRUCT_FIELD":
            return {
              severity: "error",
              message: `the field \`${error.error.name}\` is already set`,
              primary: { position: error.error.position, length: error.error.length },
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
      return ["add a number, string, boolean, identifier, call, struct literal, or parenthesized expression here"];
    case "RPAREN_SYMBOL":
      return ["close the parenthesized expression with `)`"];
    case "RBRACE_SYMBOL":
      return ["close the block or type body with `}`"];
    default:
      return [];
  }
}

function readableToken(value: string): string {
  const readableTokens = new Map<string, string>([
    ["ASSIGN_SYMBOL", "`=`"],
    ["LET_KEYWORD", "`let`"],
    ["IF_KEYWORD", "`if`"],
    ["TYPE_KEYWORD", "`type`"],
    ["FN_KEYWORD", "`fn`"],
    ["RETURN_KEYWORD", "`return`"],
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
    ["SCOPE_SYMBOL", "`::`"],
    ["DOT_SYMBOL", "`.`"],
    ["COMMA_SYMBOL", "`,`"],
    ["ARROW_SYMBOL", "`->`"],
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

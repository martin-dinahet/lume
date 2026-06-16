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
          help: ["no token starts with this character"],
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
          help: helpForUnexpectedEof(error.error.expected),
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
              message: unknownFunctionMessage(error.error),
              primary: { position: error.error.position, length: error.error.length },
            };

          case "INVALID_CALL_TARGET":
            return {
              severity: "error",
              message: "this expression is not callable",
              primary: { position: error.error.position, length: error.error.length },
              help: ["call a function name, a scoped function like `Type::name`, or a method like `value.name`"],
            };

          case "WRONG_ARGUMENT_COUNT":
            return {
              severity: "error",
              message: `\`${error.error.name}\` expects ${error.error.expected} argument(s), got ${error.error.got}`,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.declarationPosition,
                  length: error.error.declarationLength,
                  label: `\`${error.error.name}\` is declared with ${error.error.expected} parameter(s) here`,
                },
              ],
            };

          case "INVALID_RECEIVER":
            return {
              severity: "error",
              message: `cannot access a field on \`${error.error.receiver}\``,
              primary: { position: error.error.position, length: error.error.length },
              help: ["member access with `.` requires a user-defined type with declared fields"],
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
              message: `\`${error.error.functionName}\` must return \`${error.error.expected}\``,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.declarationPosition,
                  length: error.error.declarationLength,
                  label: `\`${error.error.functionName}\` declares return type \`${error.error.expected}\` here`,
                },
              ],
              help: ["return a value or change the function return type to `Void`"],
            };

          case "UNEXPECTED_RETURN_VALUE":
            return {
              severity: "error",
              message: `\`${error.error.functionName}\` returns \`${error.error.expected}\`, so it cannot return a value`,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.declarationPosition,
                  length: error.error.declarationLength,
                  label: `\`${error.error.functionName}\` declares return type \`${error.error.expected}\` here`,
                },
              ],
              help: ["use `return;` or change the function return type"],
            };

          case "MISSING_STRUCT_FIELD":
            return {
              severity: "error",
              message: `missing field \`${error.error.name}\` for \`${error.error.structName}\``,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.declarationPosition,
                  length: error.error.declarationLength,
                  label: `\`${error.error.name}\` is required by \`${error.error.structName}\` here`,
                },
              ],
            };

          case "DUPLICATE_STRUCT_FIELD":
            return {
              severity: "error",
              message: `the field \`${error.error.name}\` is already set`,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "RETURN_TYPE_MISMATCH":
            return {
              severity: "error",
              message: `\`${error.error.functionName}\` returns \`${error.error.expected}\`, but this return value is \`${error.error.got}\``,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.declarationPosition,
                  length: error.error.declarationLength,
                  label: `\`${error.error.functionName}\` declares return type \`${error.error.expected}\` here`,
                },
              ],
              help: ["return a matching value or change the function return type"],
            };

          case "VARIABLE_TYPE_MISMATCH":
            return {
              severity: "error",
              message: `\`${error.error.name}\` is annotated as \`${error.error.expected}\`, but the initializer is \`${error.error.got}\``,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.annotationPosition,
                  length: error.error.annotationLength,
                  label: `\`${error.error.name}\` is annotated as \`${error.error.expected}\` here`,
                },
              ],
            };

          case "ASSIGNMENT_TYPE_MISMATCH":
            return {
              severity: "error",
              message: `cannot assign \`${error.error.got}\` to \`${error.error.target}\`, which is \`${error.error.expected}\``,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.declarationPosition,
                  length: error.error.declarationLength,
                  label: `\`${error.error.target}\` is declared as \`${error.error.expected}\` here`,
                },
              ],
            };

          case "ARGUMENT_TYPE_MISMATCH":
            return {
              severity: "error",
              message: `argument ${error.error.argumentIndex + 1} of \`${error.error.functionName}\` must be \`${error.error.expected}\`, got \`${error.error.got}\``,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.parameterPosition,
                  length: error.error.parameterLength,
                  label: `parameter \`${error.error.parameterName}\` expects \`${error.error.expected}\` here`,
                },
              ],
            };

          case "FIELD_TYPE_MISMATCH":
            return {
              severity: "error",
              message: `field \`${error.error.fieldName}\` of \`${error.error.structName}\` must be \`${error.error.expected}\`, got \`${error.error.got}\``,
              primary: { position: error.error.position, length: error.error.length },
              notes: [
                {
                  position: error.error.fieldPosition,
                  length: error.error.fieldLength,
                  label: `\`${error.error.fieldName}\` is declared as \`${error.error.expected}\` here`,
                },
              ],
            };

          case "CONDITION_TYPE_MISMATCH":
            return {
              severity: "error",
              message: `\`${error.error.construct}\` conditions must be \`${error.error.expected}\`, got \`${error.error.got}\``,
              primary: { position: error.error.position, length: error.error.length },
            };

          case "OPERATOR_TYPE_MISMATCH":
            return {
              severity: "error",
              message: operatorTypeMismatchMessage(error.error),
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
          message: `internal compiler error: no JavaScript lowering for ${error.error.nodeType}`,
        };
    }
  }
}

function unknownFunctionMessage(error: {
  name: string;
  kind: "plain" | "scoped" | "method";
  receiver?: string;
}): string {
  switch (error.kind) {
    case "plain":
      return `unknown function \`${error.name}\``;
    case "scoped":
      return `unknown scoped function \`${error.name}\``;
    case "method":
      return `unknown method \`${error.name}\`${error.receiver ? ` for \`${error.receiver}\`` : ""}`;
  }
}

function operatorTypeMismatchMessage(error: {
  operator: string;
  side: "left" | "right" | "operand";
  expected: string;
  got: string;
}): string {
  if (error.side === "operand") {
    return `operator \`${error.operator}\` requires a \`${error.expected}\` operand, got \`${error.got}\``;
  }

  return `operator \`${error.operator}\` requires a \`${error.expected}\` ${error.side} operand, got \`${error.got}\``;
}

function helpForUnexpectedEof(expected: string): string[] {
  switch (expected) {
    case "SEMICOLON_SYMBOL":
      return ["terminate the assignment with `;`"];
    case "expression":
      return ["add a number, string, boolean, identifier, call, struct literal, or parenthesized expression here"];
    case "assignment target":
      return ["assign to a local variable or struct field, for example `name = value;` or `value.field = value;`"];
    case "RPAREN_SYMBOL":
      return ["close the parenthesized expression with `)`"];
    case "RBRACE_SYMBOL":
      return ["close the block or type body with `}`"];
    case "function return type after `->`":
      return ["write a return type name after `->`, for example `-> Number` or `-> Void`"];
    case "parameter type":
      return ["write a type annotation after `:`, for example `x: Number`"];
    case "field type in type declaration":
      return ["write a field type after `:`, for example `x: Number`"];
    case "field name in struct literal":
      return ["write a field assignment like `x: value`"];
    case "name after `::`":
      return ["write a scoped function name after `::`"];
    case "member name after `.`":
      return ["write a member or method name after `.`"];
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
    ["ADD_ASSIGN_SYMBOL", "`+=`"],
    ["SUB_ASSIGN_SYMBOL", "`-=`"],
    ["MUL_ASSIGN_SYMBOL", "`*=`"],
    ["DIV_ASSIGN_SYMBOL", "`/=`"],
    ["MOD_ASSIGN_SYMBOL", "`%=`"],
    ["POW_ASSIGN_SYMBOL", "`**=`"],
    ["QUESTION_SYMBOL", "`?`"],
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
  if (value === "assignment target") return "assignment target";
  if (value === "statement") return "statement";

  return value
    .replace(/_KEYWORD$/, "")
    .replace(/_SYMBOL$/, "")
    .replace(/_LITERAL$/, " literal")
    .toLowerCase();
}

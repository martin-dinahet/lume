import { err, ok, type Result } from "@punpun-dev/ts-result";
import type { Node } from "../../ast";
import { RESULT_RUNTIME_SOURCE, STDLIB_FUNCTIONS, getStdlibFunction } from "../../stdlib";
import type { TranspilerError } from "../types/transpiler-error";

export function transpile(ast: Node): Result<string, TranspilerError> {
  function indent(depth: number): string {
    return "  ".repeat(depth);
  }

  function transpileNode(node: Node, depth: number): Result<string, TranspilerError> {
    switch (node.type) {
      case "PROGRAM": {
        const body = [RESULT_RUNTIME_SOURCE, ...STDLIB_FUNCTIONS.map((fn) => fn.runtimeSource)];

        for (const statement of node.body) {
          const generated = transpileNode(statement, depth);
          if (generated.isOk()) {
            body.push(generated.value);
          } else {
            return generated;
          }
        }

        body.push("main();");

        return ok(body.join("\n\n"));
      }

      case "FN_DECLARATION": {
        const body: string[] = [];

        for (const statement of node.body) {
          const generated = transpileNode(statement, depth + 1);
          if (generated.isOk()) {
            body.push(generated.value);
          } else {
            return generated;
          }
        }

        const params = node.params.map((param) => param.name).join(", ");
        return ok(`function ${node.name}(${params}) {\n${body.join("\n")}\n${indent(depth)}}`);
      }

      case "RETURN_STATEMENT": {
        const value = transpileExpression(node.value);
        if (!value.isOk()) return value;

        return ok(`${indent(depth)}return ${value.value};`);
      }

      case "EXPRESSION_STATEMENT": {
        const value = transpileExpression(node.value);
        if (!value.isOk()) return value;

        return ok(`${indent(depth)}${value.value};`);
      }

      default:
        return transpileExpression(node);
    }
  }

  function transpileExpression(node: Node): Result<string, TranspilerError> {
    switch (node.type) {
      case "CALL_EXPRESSION": {
        const callee = getStdlibFunction(node.callee)?.nativeName ?? node.callee;
        const args: string[] = [];

        for (const arg of node.args) {
          const generated = transpileExpression(arg);
          if (generated.isOk()) {
            args.push(generated.value);
          } else {
            return generated;
          }
        }

        return ok(`${callee}(${args.join(", ")})`);
      }

      case "BINARY_EXPRESSION": {
        const left = transpileExpression(node.left);
        if (!left.isOk()) return left;

        const right = transpileExpression(node.right);
        if (!right.isOk()) return right;

        return ok(`(${left.value} ${node.operator} ${right.value})`);
      }

      case "IDENTIFIER":
        return ok(node.name);

      case "NUMBER_LITERAL":
        return ok(String(node.value));

      case "STRING_LITERAL":
        return ok(JSON.stringify(node.value));

      default:
        return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });
    }
  }

  return transpileNode(ast, 0);
}

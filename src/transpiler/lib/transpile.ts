import { err, ok, type Result } from "@punpun-dev/ts-result";
import type { Node } from "../../ast";
import type { TranspilerError } from "../types/transpiler-error";

export function transpile(ast: Node): Result<string, TranspilerError> {
  function transpileNode(node: Node): Result<string, TranspilerError> {
    switch (node.type) {
      case "PROGRAM": {
        const body: string[] = [];
        for (const statement of node.body) {
          const generated = transpileNode(statement);
          if (generated.isErr()) return generated;

          body.push(generated.unwrap());
        }

        return ok(body.join("\n"));
      }

      case "VARIABLE_DECLARATION": {
        const value = transpileExpression(node.value);
        if (value.isErr()) return err(value.error);

        return ok(`let ${node.name} = ${value.unwrap()};`);
      }

      default:
        return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });
    }
  }

  function transpileExpression(node: Node): Result<string, TranspilerError> {
    switch (node.type) {
      case "BINARY_EXPRESSION": {
        const left = transpileExpression(node.left);
        if (left.isErr()) return left;

        const right = transpileExpression(node.right);
        if (right.isErr()) return right;

        return ok(`(${left.unwrap()} ${node.operator} ${right.unwrap()})`);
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

  return transpileNode(ast);
}

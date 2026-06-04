import { err, ok, type Result } from "@punpun-dev/ts-result";
import type { Node } from "../../ast";
import type { TranspilerError } from "../types/transpiler-error";

export function transpile(ast: Node): Result<string, TranspilerError> {
  function transpileNode(node: Node, depth = 0): Result<string, TranspilerError> {
    switch (node.type) {
      case "PROGRAM": {
        const body: string[] = [];
        for (const statement of node.body) {
          const generated = transpileNode(statement, depth);
          if (generated.isErr()) return generated;

          body.push(generated.unwrap());
        }

        return ok(body.join("\n"));
      }

      case "VARIABLE_DECLARATION": {
        const value = transpileExpression(node.value);
        if (value.isErr()) return err(value.error);

        return ok(`${indent(depth)}let ${node.name} = ${value.unwrap()};`);
      }

      case "BLOCK_STATEMENT":
        return transpileBlock(node.body, depth);

      case "IF_STATEMENT": {
        const condition = transpileExpression(node.condition);
        if (condition.isErr()) return err(condition.error);

        const body = transpileBlock(node.thenBody, depth);
        if (body.isErr()) return body;

        const lines = body.unwrap().split("\n");
        lines[0] = `${indent(depth)}if (${condition.unwrap()}) {`;
        return ok(lines.join("\n"));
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

      case "UNARY_EXPRESSION": {
        const value = transpileExpression(node.value);
        if (value.isErr()) return value;

        return ok(`(${node.operator}${value.unwrap()})`);
      }

      case "IDENTIFIER":
        return ok(node.name);

      case "NUMBER_LITERAL":
        return ok(String(node.value));

      case "STRING_LITERAL":
        return ok(JSON.stringify(node.value));

      case "BOOLEAN_LITERAL":
        return ok(String(node.value));

      default:
        return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });
    }
  }

  return transpileNode(ast);

  function transpileBlock(body: Node[], depth: number): Result<string, TranspilerError> {
    const lines = [`${indent(depth)}{`];

    for (const statement of body) {
      const generated = transpileNode(statement, depth + 1);
      if (generated.isErr()) return generated;

      lines.push(generated.unwrap());
    }

    lines.push(`${indent(depth)}}`);
    return ok(lines.join("\n"));
  }

  function indent(depth: number): string {
    return "  ".repeat(depth);
  }
}

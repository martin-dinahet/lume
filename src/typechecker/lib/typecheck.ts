import { err, ok, type Result } from "@punpun-dev/ts-result";
import type { Node } from "../../ast";
import type { TypecheckerError } from "../types/typechecker-error";

export function typecheck(ast: Node): Result<Node, TypecheckerError> {
  if (ast.type !== "PROGRAM") return err({ type: "EXPECTED_PROGRAM", got: ast.type });

  const locals = new Map<string, { position: number; length: number }>();

  function checkStatement(node: Node): Result<void, TypecheckerError> {
    if (node.type !== "VARIABLE_DECLARATION") return err({ type: "EXPECTED_PROGRAM", got: node.type });
    const existing = locals.get(node.name);
    if (existing) {
      return err({
        type: "DUPLICATE_LOCAL",
        name: node.name,
        position: node.namePosition,
        length: node.nameLength,
        previousPosition: existing.position,
        previousLength: existing.length,
      });
    }

    const value = checkExpression(node.value);
    if (value.isErr()) return value;

    locals.set(node.name, { position: node.namePosition, length: node.nameLength });
    return ok(undefined);
  }

  function checkExpression(node: Node): Result<void, TypecheckerError> {
    switch (node.type) {
      case "NUMBER_LITERAL":
        return ok(undefined);

      case "IDENTIFIER":
        return locals.has(node.name)
          ? ok(undefined)
          : err({ type: "UNKNOWN_IDENTIFIER", name: node.name, position: node.position, length: node.length });

      case "BINARY_EXPRESSION": {
        const left = checkExpression(node.left);
        if (left.isErr()) return left;

        return checkExpression(node.right);
      }

      default:
        return err({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  for (const statement of ast.body) {
    const checked = checkStatement(statement);
    if (checked.isErr()) return err(checked.error);
  }

  return ok(ast);
}

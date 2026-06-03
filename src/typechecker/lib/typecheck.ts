import { err, ok, type Result } from "@punpun-dev/ts-result";
import type { Node, TypeAnnotation } from "../../ast";
import { LITE_TYPES, NUM_TYPE, STR_TYPE } from "../constants/lite-types";
import type { LiteType } from "../types/lite-type";
import type { LocalBinding } from "../types/local-binding";
import type { TypecheckerError } from "../types/typechecker-error";

export function typecheck(ast: Node): Result<Node, TypecheckerError> {
  if (ast.type !== "PROGRAM") return err({ type: "EXPECTED_PROGRAM", got: ast.type });

  const locals = new Map<string, LocalBinding>();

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

    const valueType = checkExpression(node.value);
    if (valueType.isErr()) return valueType;
    const inferredType = valueType.unwrap();

    let declaredType: LiteType | undefined;
    if (node.annotation) {
      const resolvedType = resolveTypeAnnotation(node.annotation);
      if (resolvedType.isErr()) return resolvedType;
      declaredType = resolvedType.unwrap();

      const assignable = assertAssignable(declaredType, inferredType, {
        position: node.annotation.position,
        length: node.annotation.length,
      });
      if (assignable.isErr()) return assignable;
    }

    locals.set(node.name, {
      type: declaredType ?? inferredType,
      position: node.namePosition,
      length: node.nameLength,
      ...(node.annotation ? { annotation: node.annotation } : {}),
    });
    return ok(undefined);
  }

  function checkExpression(node: Node): Result<LiteType, TypecheckerError> {
    switch (node.type) {
      case "NUMBER_LITERAL":
        return ok(NUM_TYPE);

      case "STRING_LITERAL":
        return ok(STR_TYPE);

      case "IDENTIFIER": {
        const local = locals.get(node.name);
        return local
          ? ok(local.type)
          : err({ type: "UNKNOWN_IDENTIFIER", name: node.name, position: node.position, length: node.length });
      }

      case "BINARY_EXPRESSION": {
        const leftType = checkExpression(node.left);
        if (leftType.isErr()) return leftType;
        const checkedLeftType = leftType.unwrap();

        const leftAssignable = assertAssignable(NUM_TYPE, checkedLeftType, spanForNode(node.left));
        if (leftAssignable.isErr()) return leftAssignable;

        const rightType = checkExpression(node.right);
        if (rightType.isErr()) return rightType;
        const checkedRightType = rightType.unwrap();

        const rightAssignable = assertAssignable(NUM_TYPE, checkedRightType, spanForNode(node.right));
        if (rightAssignable.isErr()) return rightAssignable;

        return ok(NUM_TYPE);
      }

      default:
        return err({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  function resolveTypeAnnotation(annotation: TypeAnnotation): Result<LiteType, TypecheckerError> {
    const type = LITE_TYPES.get(annotation.name);
    if (type) return ok(type);

    return err({
      type: "UNKNOWN_TYPE",
      name: annotation.name,
      position: annotation.position,
      length: annotation.length,
    });
  }

  function assertAssignable(
    expected: LiteType,
    actual: LiteType,
    span: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (isSameType(expected, actual)) return ok(undefined);

    return err({
      type: "TYPE_MISMATCH",
      expected: formatType(expected),
      got: formatType(actual),
      position: span.position,
      length: span.length,
    });
  }

  function isSameType(left: LiteType, right: LiteType): boolean {
    return left.kind === right.kind;
  }

  function formatType(type: LiteType): string {
    return type.kind;
  }

  function spanForNode(node: Node): { position: number; length: number } {
    switch (node.type) {
      case "IDENTIFIER":
      case "NUMBER_LITERAL":
      case "STRING_LITERAL":
        return { position: node.position, length: node.length };

      case "BINARY_EXPRESSION": {
        const left = spanForNode(node.left);
        const right = spanForNode(node.right);
        return { position: left.position, length: right.position + right.length - left.position };
      }

      case "VARIABLE_DECLARATION":
        return { position: node.namePosition, length: node.nameLength };

      case "PROGRAM":
        return { position: 0, length: 1 };
    }
  }

  for (const statement of ast.body) {
    const checked = checkStatement(statement);
    if (checked.isErr()) return err(checked.error);
  }

  return ok(ast);
}

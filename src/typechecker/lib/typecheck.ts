import { err, ok, type Result } from "@punpun-dev/ts-result";
import type { Node, TypeAnnotation } from "../../ast";
import { BOOLEAN_TYPE, LUME_TYPES, NUMBER_TYPE, STRING_TYPE } from "../constants/lume-types";
import type { LumeType } from "../types/lume-type";
import type { LocalBinding } from "../types/local-binding";
import type { TypecheckerError } from "../types/typechecker-error";

type Scope = {
  bindings: Map<string, LocalBinding>;
  parent?: Scope;
};

export function typecheck(ast: Node): Result<Node, TypecheckerError> {
  if (ast.type !== "PROGRAM") return err({ type: "EXPECTED_PROGRAM", got: ast.type });

  function checkStatement(node: Node, scope: Scope): Result<void, TypecheckerError> {
    switch (node.type) {
      case "VARIABLE_DECLARATION":
        return checkVariableDeclaration(node, scope);

      case "BLOCK_STATEMENT":
        return checkStatements(node.body, createChildScope(scope));

      case "IF_STATEMENT": {
        const conditionType = checkExpression(node.condition, scope);
        if (conditionType.isErr()) return conditionType;

        const assignable = assertAssignable(BOOLEAN_TYPE, conditionType.unwrap(), spanForNode(node.condition));
        if (assignable.isErr()) return assignable;

        return checkStatements(node.thenBody, createChildScope(scope));
      }

      default:
        return err({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  function checkStatements(nodes: Node[], scope: Scope): Result<void, TypecheckerError> {
    for (const node of nodes) {
      const checked = checkStatement(node, scope);
      if (checked.isErr()) return err(checked.error);
    }

    return ok(undefined);
  }

  function checkVariableDeclaration(
    node: Extract<Node, { type: "VARIABLE_DECLARATION" }>,
    scope: Scope,
  ): Result<void, TypecheckerError> {
    const existing = scope.bindings.get(node.name);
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

    const valueType = checkExpression(node.value, scope);
    if (valueType.isErr()) return valueType;
    const inferredType = valueType.unwrap();

    let declaredType: LumeType | undefined;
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

    scope.bindings.set(node.name, {
      type: declaredType ?? inferredType,
      position: node.namePosition,
      length: node.nameLength,
      ...(node.annotation ? { annotation: node.annotation } : {}),
    });
    return ok(undefined);
  }

  function checkExpression(node: Node, scope: Scope): Result<LumeType, TypecheckerError> {
    switch (node.type) {
      case "NUMBER_LITERAL":
        return ok(NUMBER_TYPE);

      case "STRING_LITERAL":
        return ok(STRING_TYPE);

      case "BOOLEAN_LITERAL":
        return ok(BOOLEAN_TYPE);

      case "IDENTIFIER": {
        const local = lookupBinding(scope, node.name);
        return local
          ? ok(local.type)
          : err({ type: "UNKNOWN_IDENTIFIER", name: node.name, position: node.position, length: node.length });
      }

      case "UNARY_EXPRESSION": {
        const valueType = checkExpression(node.value, scope);
        if (valueType.isErr()) return valueType;

        const assignable = assertAssignable(BOOLEAN_TYPE, valueType.unwrap(), spanForNode(node.value));
        if (assignable.isErr()) return assignable;

        return ok(BOOLEAN_TYPE);
      }

      case "BINARY_EXPRESSION": {
        const leftType = checkExpression(node.left, scope);
        if (leftType.isErr()) return leftType;
        const checkedLeftType = leftType.unwrap();

        const rightType = checkExpression(node.right, scope);
        if (rightType.isErr()) return rightType;
        const checkedRightType = rightType.unwrap();

        if (isNumericOperator(node.operator)) {
          const leftAssignable = assertAssignable(NUMBER_TYPE, checkedLeftType, spanForNode(node.left));
          if (leftAssignable.isErr()) return leftAssignable;

          const rightAssignable = assertAssignable(NUMBER_TYPE, checkedRightType, spanForNode(node.right));
          if (rightAssignable.isErr()) return rightAssignable;

          return ok(NUMBER_TYPE);
        }

        if (isLogicalOperator(node.operator)) {
          const leftAssignable = assertAssignable(BOOLEAN_TYPE, checkedLeftType, spanForNode(node.left));
          if (leftAssignable.isErr()) return leftAssignable;

          const rightAssignable = assertAssignable(BOOLEAN_TYPE, checkedRightType, spanForNode(node.right));
          if (rightAssignable.isErr()) return rightAssignable;

          return ok(BOOLEAN_TYPE);
        }

        if (isComparisonOperator(node.operator)) {
          const sameType = assertAssignable(checkedLeftType, checkedRightType, spanForNode(node.right));
          if (sameType.isErr()) return sameType;

          return ok(BOOLEAN_TYPE);
        }

        return err({ type: "EXPECTED_PROGRAM", got: node.type });
      }

      default:
        return err({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  function createRootScope(): Scope {
    return { bindings: new Map() };
  }

  function createChildScope(parent: Scope): Scope {
    return { bindings: new Map(), parent };
  }

  function lookupBinding(scope: Scope, name: string): LocalBinding | undefined {
    return scope.bindings.get(name) ?? (scope.parent ? lookupBinding(scope.parent, name) : undefined);
  }

  function resolveTypeAnnotation(annotation: TypeAnnotation): Result<LumeType, TypecheckerError> {
    const type = LUME_TYPES.get(annotation.name);
    if (type) return ok(type);

    return err({
      type: "UNKNOWN_TYPE",
      name: annotation.name,
      position: annotation.position,
      length: annotation.length,
    });
  }

  function assertAssignable(
    expected: LumeType,
    actual: LumeType,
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

  function isSameType(left: LumeType, right: LumeType): boolean {
    return left.kind === right.kind && left.name === right.name;
  }

  function formatType(type: LumeType): string {
    return type.name;
  }

  function isNumericOperator(operator: string): boolean {
    return ["+", "-", "*", "/", "%", "**"].includes(operator);
  }

  function isComparisonOperator(operator: string): boolean {
    return ["==", "!=", "<", "<=", ">", ">="].includes(operator);
  }

  function isLogicalOperator(operator: string): boolean {
    return ["&&", "||"].includes(operator);
  }

  function spanForNode(node: Node): { position: number; length: number } {
    switch (node.type) {
      case "IDENTIFIER":
      case "NUMBER_LITERAL":
      case "STRING_LITERAL":
      case "BOOLEAN_LITERAL":
        return { position: node.position, length: node.length };

      case "UNARY_EXPRESSION": {
        const value = spanForNode(node.value);
        return { position: node.position, length: value.position + value.length - node.position };
      }

      case "BINARY_EXPRESSION": {
        const left = spanForNode(node.left);
        const right = spanForNode(node.right);
        return { position: left.position, length: right.position + right.length - left.position };
      }

      case "VARIABLE_DECLARATION":
        return { position: node.namePosition, length: node.nameLength };

      case "BLOCK_STATEMENT":
        return { position: 0, length: 1 };

      case "IF_STATEMENT":
        return spanForNode(node.condition);

      case "PROGRAM":
        return { position: 0, length: 1 };
    }
  }

  return checkStatements(ast.body, createRootScope()).map(() => ast);
}

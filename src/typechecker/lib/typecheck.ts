import { Option } from "@punpun-dev/ts-option";
import { Result } from "@punpun-dev/ts-result";
import type {
  BinaryExpressionNode,
  BlockStatementNode,
  BooleanLiteralNode,
  IdentifierNode,
  IfStatementNode,
  Node,
  NumberLiteralNode,
  ProgramNode,
  StringLiteralNode,
  TypeAnnotation,
  UnaryExpressionNode,
  VariableDeclarationNode,
} from "../../ast";
import { BOOLEAN_TYPE, LUME_TYPES, NUMBER_TYPE, STRING_TYPE } from "../constants/lume-types";
import type { LumeType } from "../types/lume-type";
import type { LocalBinding } from "../types/local-binding";
import type { TypecheckerError } from "../types/typechecker-error";

type Scope = {
  bindings: Map<string, LocalBinding>;
  parent: Option<Scope>;
};

export class Typechecker {
  private constructor(private readonly ast: Node) {}

  static typecheck(ast: Node): Result<Node, TypecheckerError> {
    return new Typechecker(ast).typecheck();
  }

  private typecheck(): Result<Node, TypecheckerError> {
    if (this.ast.type !== "PROGRAM") return Result.failure({ type: "EXPECTED_PROGRAM", got: this.ast.type });

    const checked = this.checkStatements(this.ast.body, this.createRootScope());
    if (checked.isFailure()) return checked;

    return Result.success(this.ast);
  }

  private checkStatement(node: Node, scope: Scope): Result<void, TypecheckerError> {
    switch (node.type) {
      case "VARIABLE_DECLARATION":
        return this.checkVariableDeclaration(node, scope);

      case "BLOCK_STATEMENT":
        return this.checkStatements(node.body, this.createChildScope(scope));

      case "IF_STATEMENT": {
        const conditionType = this.checkExpression(node.condition, scope);
        if (conditionType.isFailure()) return conditionType;

        const assignable = this.assertAssignable(BOOLEAN_TYPE, conditionType.unwrapOrThrow(), this.spanForNode(node.condition));
        if (assignable.isFailure()) return assignable;

        return this.checkStatements(node.thenBody, this.createChildScope(scope));
      }

      default:
        return Result.failure({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  private checkStatements(nodes: Node[], scope: Scope): Result<void, TypecheckerError> {
    for (const node of nodes) {
      const checked = this.checkStatement(node, scope);
      if (checked.isFailure()) return checked;
    }

    return Result.success(undefined);
  }

  private checkVariableDeclaration(node: VariableDeclarationNode, scope: Scope): Result<void, TypecheckerError> {
    const existing = scope.bindings.get(node.name);
    if (existing) {
      return Result.failure({
        type: "DUPLICATE_LOCAL",
        name: node.name,
        position: node.namePosition,
        length: node.nameLength,
        previousPosition: existing.position,
        previousLength: existing.length,
      });
    }

    const valueType = this.checkExpression(node.value, scope);
    if (valueType.isFailure()) return valueType;

    let declaredType: LumeType | undefined;
    if (node.annotation) {
      const resolvedType = this.resolveTypeAnnotation(node.annotation);
      if (resolvedType.isFailure()) return resolvedType;
      declaredType = resolvedType.unwrapOrThrow();

      const assignable = this.assertAssignable(declaredType, valueType.unwrapOrThrow(), {
        position: node.annotation.position,
        length: node.annotation.length,
      });
      if (assignable.isFailure()) return assignable;
    }

    scope.bindings.set(node.name, {
      type: declaredType ?? valueType.unwrapOrThrow(),
      position: node.namePosition,
      length: node.nameLength,
      ...(node.annotation ? { annotation: node.annotation } : {}),
    });

    return Result.success(undefined);
  }

  private checkExpression(node: Node, scope: Scope): Result<LumeType, TypecheckerError> {
    switch (node.type) {
      case "NUMBER_LITERAL":
        return Result.success(NUMBER_TYPE);

      case "STRING_LITERAL":
        return Result.success(STRING_TYPE);

      case "BOOLEAN_LITERAL":
        return Result.success(BOOLEAN_TYPE);

      case "IDENTIFIER": {
        const local = this.lookupBinding(scope, node.name);
        return local.isSome()
          ? Result.success(local.value.type)
          : Result.failure({ type: "UNKNOWN_IDENTIFIER", name: node.name, position: node.position, length: node.length });
      }

      case "UNARY_EXPRESSION": {
        const valueType = this.checkExpression(node.value, scope);
        if (valueType.isFailure()) return valueType;

        const assignable = this.assertAssignable(BOOLEAN_TYPE, valueType.unwrapOrThrow(), this.spanForNode(node.value));
        if (assignable.isFailure()) return assignable;

        return Result.success(BOOLEAN_TYPE);
      }

      case "BINARY_EXPRESSION": {
        const leftType = this.checkExpression(node.left, scope);
        if (leftType.isFailure()) return leftType;

        const rightType = this.checkExpression(node.right, scope);
        if (rightType.isFailure()) return rightType;

        if (this.isNumericOperator(node.operator)) {
          const leftAssignable = this.assertAssignable(NUMBER_TYPE, leftType.unwrapOrThrow(), this.spanForNode(node.left));
          if (leftAssignable.isFailure()) return leftAssignable;

          const rightAssignable = this.assertAssignable(NUMBER_TYPE, rightType.unwrapOrThrow(), this.spanForNode(node.right));
          if (rightAssignable.isFailure()) return rightAssignable;

          return Result.success(NUMBER_TYPE);
        }

        if (this.isLogicalOperator(node.operator)) {
          const leftAssignable = this.assertAssignable(BOOLEAN_TYPE, leftType.unwrapOrThrow(), this.spanForNode(node.left));
          if (leftAssignable.isFailure()) return leftAssignable;

          const rightAssignable = this.assertAssignable(BOOLEAN_TYPE, rightType.unwrapOrThrow(), this.spanForNode(node.right));
          if (rightAssignable.isFailure()) return rightAssignable;

          return Result.success(BOOLEAN_TYPE);
        }

        if (this.isComparisonOperator(node.operator)) {
          const sameType = this.assertAssignable(leftType.unwrapOrThrow(), rightType.unwrapOrThrow(), this.spanForNode(node.right));
          if (sameType.isFailure()) return sameType;

          return Result.success(BOOLEAN_TYPE);
        }

        return Result.failure({ type: "EXPECTED_PROGRAM", got: node.type });
      }

      default:
        return Result.failure({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  private createRootScope(): Scope {
    return { bindings: new Map(), parent: Option.none() };
  }

  private createChildScope(parent: Scope): Scope {
    return { bindings: new Map(), parent: Option.some(parent) };
  }

  private lookupBinding(scope: Scope, name: string): Option<LocalBinding> {
    const binding = Option.fromNullable(scope.bindings.get(name));
    if (binding.isSome()) return binding;

    return scope.parent.flatMapValue((parent) => this.lookupBinding(parent, name));
  }

  private resolveTypeAnnotation(annotation: TypeAnnotation): Result<LumeType, TypecheckerError> {
    const type = Option.fromNullable(LUME_TYPES.get(annotation.name));
    if (type.isSome()) return Result.success(type.value);

    return Result.failure({
      type: "UNKNOWN_TYPE",
      name: annotation.name,
      position: annotation.position,
      length: annotation.length,
    });
  }

  private assertAssignable(
    expected: LumeType,
    actual: LumeType,
    span: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (this.isSameType(expected, actual)) return Result.success(undefined);

    return Result.failure({
      type: "TYPE_MISMATCH",
      expected: this.formatType(expected),
      got: this.formatType(actual),
      position: span.position,
      length: span.length,
    });
  }

  private isSameType(left: LumeType, right: LumeType): boolean {
    return left.kind === right.kind && left.name === right.name;
  }

  private formatType(type: LumeType): string {
    return type.name;
  }

  private isNumericOperator(operator: string): boolean {
    return ["+", "-", "*", "/", "%", "**"].includes(operator);
  }

  private isComparisonOperator(operator: string): boolean {
    return ["==", "!=", "<", "<=", ">", ">="].includes(operator);
  }

  private isLogicalOperator(operator: string): boolean {
    return ["&&", "||"].includes(operator);
  }

  private spanForNode(node: Node): { position: number; length: number } {
    switch (node.type) {
      case "IDENTIFIER":
      case "NUMBER_LITERAL":
      case "STRING_LITERAL":
      case "BOOLEAN_LITERAL":
        return this.spanForLiteralNode(node);

      case "UNARY_EXPRESSION":
        return this.spanForUnaryExpression(node);

      case "BINARY_EXPRESSION":
        return this.spanForBinaryExpression(node);

      case "VARIABLE_DECLARATION":
        return this.spanForVariableDeclaration(node);

      case "BLOCK_STATEMENT":
        return this.spanForBlockStatement(node);

      case "IF_STATEMENT":
        return this.spanForIfStatement(node);

      case "PROGRAM":
        return this.spanForProgram(node);
    }
  }

  private spanForLiteralNode(node: IdentifierNode | NumberLiteralNode | StringLiteralNode | BooleanLiteralNode): {
    position: number;
    length: number;
  } {
    return { position: node.position, length: node.length };
  }

  private spanForUnaryExpression(node: UnaryExpressionNode): { position: number; length: number } {
    const value = this.spanForNode(node.value);
    return { position: node.position, length: value.position + value.length - node.position };
  }

  private spanForBinaryExpression(node: BinaryExpressionNode): { position: number; length: number } {
    const left = this.spanForNode(node.left);
    const right = this.spanForNode(node.right);
    return { position: left.position, length: right.position + right.length - left.position };
  }

  private spanForVariableDeclaration(node: VariableDeclarationNode): { position: number; length: number } {
    return { position: node.namePosition, length: node.nameLength };
  }

  private spanForBlockStatement(node: BlockStatementNode): { position: number; length: number } {
    node.body;
    return { position: 0, length: 1 };
  }

  private spanForIfStatement(node: IfStatementNode): { position: number; length: number } {
    return this.spanForNode(node.condition);
  }

  private spanForProgram(node: ProgramNode): { position: number; length: number } {
    node.body;
    return { position: 0, length: 1 };
  }
}

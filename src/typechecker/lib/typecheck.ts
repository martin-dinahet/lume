import { Option } from "@punpun-dev/ts-option";
import { Result } from "@punpun-dev/ts-result";
import type {
  AssignmentStatementNode,
  AssignmentTargetNode,
  BinaryExpressionNode,
  BlockStatementNode,
  BooleanLiteralNode,
  CallExpressionNode,
  FunctionDeclarationNode,
  IdentifierNode,
  IfStatementNode,
  MemberAccessExpressionNode,
  Node,
  NumberLiteralNode,
  ProgramNode,
  ReturnType,
  ScopedAccessExpressionNode,
  StringLiteralNode,
  StructLiteralExpressionNode,
  TypeAnnotation,
  UnaryExpressionNode,
  VariableDeclarationNode,
} from "../../ast";
import { BOOLEAN_TYPE, LUME_TYPES, NUMBER_TYPE, STRING_TYPE, VOID_TYPE } from "../constants/lume-types";
import type { FunctionId, FunctionKind, FunctionSymbol, ParameterSymbol, ResolvedCall } from "../types/function-symbol";
import type { LocalBinding } from "../types/local-binding";
import type { LumeType } from "../types/lume-type";
import type { TypecheckerError } from "../types/typechecker-error";

type Scope = {
  bindings: Map<string, LocalBinding>;
  parent: Option<Scope>;
};

type FunctionContext = {
  symbol: FunctionSymbol;
};

type FieldSymbol = {
  type: LumeType;
  position: number;
  length: number;
};

type AssignmentTarget = {
  name: string;
  type: LumeType;
  span: { position: number; length: number };
  declarationSpan: { position: number; length: number };
};

export class Typechecker {
  private readonly types = new Map<string, { type: LumeType; position: number; length: number; builtin: boolean }>();
  private readonly fieldsByType = new Map<string, Map<string, FieldSymbol>>();
  private readonly functionsByKey = new Map<string, FunctionId>();
  private readonly methodsByReceiver = new Map<string, Map<string, FunctionId>>();
  private readonly functionSymbols = new Map<FunctionId, FunctionSymbol>();
  private nextFunctionId = 0;

  private constructor(private readonly ast: Node) {
    for (const [name, type] of LUME_TYPES) {
      this.types.set(name, { type, position: 0, length: name.length, builtin: true });
    }
  }

  static typecheck(ast: Node): Result<Node, TypecheckerError> {
    return new Typechecker(ast).typecheck();
  }

  private typecheck(): Result<Node, TypecheckerError> {
    if (this.ast.type !== "PROGRAM") return Result.failure({ type: "EXPECTED_PROGRAM", got: this.ast.type });

    const types = this.registerTypeDeclarations(this.ast);
    if (types.isFailure()) return types;

    const fields = this.resolveTypeFields(this.ast);
    if (fields.isFailure()) return fields;

    const functions = this.registerFunctionDeclarations(this.ast);
    if (functions.isFailure()) return functions;

    const checked = this.checkStatements(this.ast.body, this.createRootScope(), undefined);
    if (checked.isFailure()) return checked;

    return Result.success(this.ast);
  }

  private registerTypeDeclarations(program: ProgramNode): Result<void, TypecheckerError> {
    for (const node of program.body) {
      if (node.type !== "TYPE_DECLARATION") continue;

      const existing = this.types.get(node.name);
      if (existing) {
        return Result.failure({
          type: "DUPLICATE_TYPE",
          name: node.name,
          position: node.namePosition,
          length: node.nameLength,
          previousPosition: existing.position,
          previousLength: existing.length,
        });
      }

      this.types.set(node.name, {
        type: { kind: "named", name: node.name },
        position: node.namePosition,
        length: node.nameLength,
        builtin: false,
      });
    }

    return Result.success(undefined);
  }

  private resolveTypeFields(program: ProgramNode): Result<void, TypecheckerError> {
    for (const node of program.body) {
      if (node.type !== "TYPE_DECLARATION") continue;

      const fields = new Map<string, FieldSymbol>();
      for (const field of node.fields) {
        const existing = fields.get(field.name);
        if (existing) {
          return Result.failure({
            type: "DUPLICATE_FIELD",
            name: field.name,
            position: field.namePosition,
            length: field.nameLength,
            previousPosition: existing.position,
            previousLength: existing.length,
          });
        }

        const fieldType = this.resolveTypeAnnotation(field.annotation);
        if (fieldType.isFailure()) return fieldType;

        fields.set(field.name, {
          type: fieldType.unwrapOrThrow(),
          position: field.namePosition,
          length: field.nameLength,
        });
      }
      this.fieldsByType.set(node.name, fields);
    }

    return Result.success(undefined);
  }

  private registerFunctionDeclarations(program: ProgramNode): Result<void, TypecheckerError> {
    for (const node of program.body) {
      if (node.type !== "FUNCTION_DECLARATION") continue;

      const symbol = this.buildFunctionSymbol(node);
      if (symbol.isFailure()) return symbol;
      const functionSymbol = symbol.unwrapOrThrow();

      if (functionSymbol.kind === "method" && node.namespace) {
        const methods = this.methodsByReceiver.get(node.namespace.name) ?? new Map<string, FunctionId>();
        const existing = this.lookupFunctionSymbol(methods.get(node.name));
        if (existing) return this.duplicateFunction(node, functionSymbol.displayName, existing);

        methods.set(node.name, functionSymbol.id);
        this.methodsByReceiver.set(node.namespace.name, methods);
        this.functionSymbols.set(functionSymbol.id, functionSymbol);
        continue;
      }

      const key = this.keyForFunctionDeclaration(node);
      const existing = this.lookupFunctionSymbol(this.functionsByKey.get(key));
      if (existing) return this.duplicateFunction(node, functionSymbol.displayName, existing);

      this.functionsByKey.set(key, functionSymbol.id);
      this.functionSymbols.set(functionSymbol.id, functionSymbol);
    }

    return Result.success(undefined);
  }

  private duplicateFunction(
    node: FunctionDeclarationNode,
    name: string,
    existing: FunctionSymbol,
  ): Result<void, TypecheckerError> {
    return Result.failure({
      type: "DUPLICATE_FUNCTION",
      name,
      position: node.namePosition,
      length: node.nameLength,
      previousPosition: existing.declarationSpan.position,
      previousLength: existing.declarationSpan.length,
    });
  }

  private buildFunctionSymbol(node: FunctionDeclarationNode): Result<FunctionSymbol, TypecheckerError> {
    const returnType = this.resolveReturnType(node.returnType);
    if (returnType.isFailure()) return returnType;

    const params: ParameterSymbol[] = [];
    let kind: FunctionKind = node.namespace ? "scoped" : "plain";
    let receiverType: LumeType | undefined;

    for (let index = 0; index < node.parameters.length; index += 1) {
      const parameter = node.parameters[index];
      if (!parameter) continue;

      if (index === 0 && node.namespace && parameter.name === "self" && !parameter.annotation) {
        const receiver = this.types.get(node.namespace.name);
        if (!receiver || receiver.builtin) {
          return Result.failure({
            type: "UNKNOWN_TYPE",
            name: node.namespace.name,
            position: node.namespace.position,
            length: node.namespace.length,
          });
        }
        receiverType = receiver.type;
        params.push({
          name: parameter.name,
          type: receiver.type,
          span: { position: parameter.namePosition, length: parameter.nameLength },
        });
        kind = "method";
        continue;
      }

      if (!parameter.annotation) {
        return Result.failure({
          type: "UNKNOWN_TYPE",
          name: parameter.name,
          position: parameter.namePosition,
          length: parameter.nameLength,
        });
      }

      const parameterType = this.resolveTypeAnnotation(parameter.annotation);
      if (parameterType.isFailure()) return parameterType;
      params.push({
        name: parameter.name,
        type: parameterType.unwrapOrThrow(),
        span: { position: parameter.namePosition, length: parameter.nameLength },
      });
    }

    const namespaceName = node.namespace?.name;
    const symbol: FunctionSymbol = {
      id: this.createFunctionId(),
      name: node.name,
      displayName: namespaceName ? `${namespaceName}::${node.name}` : node.name,
      ...(namespaceName ? { namespace: namespaceName } : {}),
      kind,
      ...(receiverType ? { receiverType } : {}),
      params,
      returnType: returnType.unwrapOrThrow(),
      declarationSpan: { position: node.namePosition, length: node.nameLength },
      emittedName: this.emittedNameForFunction({ name: node.name, namespace: namespaceName }),
    };
    return Result.success(symbol);
  }

  private checkStatement(
    node: Node,
    scope: Scope,
    context: FunctionContext | undefined,
  ): Result<void, TypecheckerError> {
    switch (node.type) {
      case "TYPE_DECLARATION":
        return Result.success(undefined);

      case "FUNCTION_DECLARATION":
        return this.checkFunctionDeclaration(node);

      case "VARIABLE_DECLARATION":
        return this.checkVariableDeclaration(node, scope);

      case "ASSIGNMENT_STATEMENT":
        return this.checkAssignmentStatement(node, scope);

      case "BLOCK_STATEMENT":
        return this.checkStatements(node.body, this.createChildScope(scope), context);

      case "IF_STATEMENT": {
        const conditionType = this.checkExpression(node.condition, scope);
        if (conditionType.isFailure()) return conditionType;

        const assignable = this.assertConditionAssignable(
          "if",
          BOOLEAN_TYPE,
          conditionType.unwrapOrThrow(),
          this.spanForNode(node.condition),
        );
        if (assignable.isFailure()) return assignable;

        return this.checkStatements(node.thenBody, this.createChildScope(scope), context);
      }

      case "RETURN_STATEMENT":
        return this.checkReturnStatement(node, scope, context);

      case "EXPRESSION_STATEMENT": {
        const expression = this.checkExpression(node.value, scope);
        if (expression.isFailure()) return expression;
        return Result.success(undefined);
      }

      default:
        return Result.failure({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  private checkStatements(
    nodes: Node[],
    scope: Scope,
    context: FunctionContext | undefined,
  ): Result<void, TypecheckerError> {
    for (const node of nodes) {
      const checked = this.checkStatement(node, scope, context);
      if (checked.isFailure()) return checked;
    }

    return Result.success(undefined);
  }

  private checkFunctionDeclaration(node: FunctionDeclarationNode): Result<void, TypecheckerError> {
    const symbol = this.lookupFunctionDeclaration(node);
    if (!symbol) {
      return Result.failure({
        type: "UNKNOWN_FUNCTION",
        name: node.namespace ? `${node.namespace.name}::${node.name}` : node.name,
        kind: node.namespace ? "scoped" : "plain",
        position: node.namePosition,
        length: node.nameLength,
      });
    }

    const scope = this.createRootScope();
    for (let index = 0; index < node.parameters.length; index += 1) {
      const parameter = node.parameters[index];
      const parameterSymbol = symbol.params[index];
      if (!parameter || !parameterSymbol) continue;

      const existing = scope.bindings.get(parameter.name);
      if (existing) {
        return Result.failure({
          type: "DUPLICATE_LOCAL",
          name: parameter.name,
          position: parameter.namePosition,
          length: parameter.nameLength,
          previousPosition: existing.position,
          previousLength: existing.length,
        });
      }

      scope.bindings.set(parameter.name, {
        type: parameterSymbol.type,
        position: parameter.namePosition,
        length: parameter.nameLength,
        ...(parameter.annotation ? { annotation: parameter.annotation } : {}),
      });
    }

    return this.checkStatements(node.body, scope, { symbol });
  }

  private lookupFunctionDeclaration(node: FunctionDeclarationNode): FunctionSymbol | undefined {
    if (node.namespace && node.parameters[0]?.name === "self" && !node.parameters[0]?.annotation) {
      return this.lookupFunctionSymbol(this.methodsByReceiver.get(node.namespace.name)?.get(node.name));
    }
    return this.lookupFunctionSymbol(this.functionsByKey.get(this.keyForFunctionDeclaration(node)));
  }

  private keyForFunctionDeclaration(node: FunctionDeclarationNode): string {
    return node.namespace ? `${node.namespace.name}::${node.name}` : node.name;
  }

  private checkReturnStatement(
    node: Extract<Node, { type: "RETURN_STATEMENT" }>,
    scope: Scope,
    context: FunctionContext | undefined,
  ): Result<void, TypecheckerError> {
    if (!context)
      return Result.failure({ type: "RETURN_OUTSIDE_FUNCTION", position: node.position, length: node.length });

    if (!node.value) {
      if (this.isSameType(context.symbol.returnType, VOID_TYPE)) return Result.success(undefined);
      return Result.failure({
        type: "MISSING_RETURN_VALUE",
        functionName: context.symbol.displayName,
        expected: this.formatType(context.symbol.returnType),
        position: node.position,
        length: node.length,
        declarationPosition: context.symbol.declarationSpan.position,
        declarationLength: context.symbol.declarationSpan.length,
      });
    }

    if (this.isSameType(context.symbol.returnType, VOID_TYPE)) {
      return Result.failure({
        type: "UNEXPECTED_RETURN_VALUE",
        functionName: context.symbol.displayName,
        expected: this.formatType(context.symbol.returnType),
        position: node.position,
        length: node.length,
        declarationPosition: context.symbol.declarationSpan.position,
        declarationLength: context.symbol.declarationSpan.length,
      });
    }

    const valueType = this.checkExpression(node.value, scope);
    if (valueType.isFailure()) return valueType;

    return this.assertReturnAssignable(context.symbol, valueType.unwrapOrThrow(), this.spanForNode(node.value));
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

      const assignable = this.assertVariableAssignable(
        node.name,
        declaredType,
        valueType.unwrapOrThrow(),
        this.spanForNode(node.value),
        { position: node.annotation.position, length: node.annotation.length },
      );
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

  private checkAssignmentStatement(node: AssignmentStatementNode, scope: Scope): Result<void, TypecheckerError> {
    const target = this.resolveAssignmentTarget(node.target, scope);
    if (target.isFailure()) return target;
    const resolvedTarget = target.unwrapOrThrow();

    const valueType = this.checkExpression(node.value, scope);
    if (valueType.isFailure()) return valueType;

    if (node.operator === "=") {
      return this.assertAssignmentAssignable(resolvedTarget, valueType.unwrapOrThrow(), this.spanForNode(node.value));
    }

    const targetAssignable = this.assertOperatorAssignable(
      node.operator,
      "left",
      NUMBER_TYPE,
      resolvedTarget.type,
      resolvedTarget.span,
    );
    if (targetAssignable.isFailure()) return targetAssignable;

    return this.assertOperatorAssignable(
      node.operator,
      "right",
      NUMBER_TYPE,
      valueType.unwrapOrThrow(),
      this.spanForNode(node.value),
    );
  }

  private resolveAssignmentTarget(
    node: AssignmentTargetNode,
    scope: Scope,
  ): Result<AssignmentTarget, TypecheckerError> {
    switch (node.type) {
      case "IDENTIFIER": {
        const local = this.lookupBinding(scope, node.name);
        if (local.isSome()) {
          const binding = local.value;

          return Result.success({
            name: node.name,
            type: binding.type,
            span: { position: node.position, length: node.length },
            declarationSpan: { position: binding.position, length: binding.length },
          });
        }

        return Result.failure({
          type: "UNKNOWN_IDENTIFIER",
          name: node.name,
          position: node.position,
          length: node.length,
        });
      }

      case "MEMBER_ACCESS_EXPRESSION": {
        const receiverType = this.checkExpression(node.object, scope);
        if (receiverType.isFailure()) return receiverType;

        const receiver = receiverType.unwrapOrThrow();
        if (receiver.kind !== "named") {
          return Result.failure({
            type: "INVALID_RECEIVER",
            receiver: this.formatType(receiver),
            position: node.memberPosition,
            length: node.memberLength,
          });
        }

        const fields = this.fieldsByType.get(receiver.name);
        if (!fields) {
          return Result.failure({
            type: "INVALID_RECEIVER",
            receiver: this.formatType(receiver),
            position: node.memberPosition,
            length: node.memberLength,
          });
        }

        const field = fields.get(node.member);
        if (!field) {
          return Result.failure({
            type: "UNKNOWN_FIELD",
            field: node.member,
            receiver: receiver.name,
            position: node.memberPosition,
            length: node.memberLength,
          });
        }

        return Result.success({
          name: `${receiver.name}.${node.member}`,
          type: field.type,
          span: { position: node.memberPosition, length: node.memberLength },
          declarationSpan: { position: field.position, length: field.length },
        });
      }
    }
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
          : Result.failure({
              type: "UNKNOWN_IDENTIFIER",
              name: node.name,
              position: node.position,
              length: node.length,
            });
      }

      case "UNARY_EXPRESSION": {
        const valueType = this.checkExpression(node.value, scope);
        if (valueType.isFailure()) return valueType;

        const assignable = this.assertOperatorAssignable(
          node.operator,
          "operand",
          BOOLEAN_TYPE,
          valueType.unwrapOrThrow(),
          this.spanForNode(node.value),
        );
        if (assignable.isFailure()) return assignable;

        return Result.success(BOOLEAN_TYPE);
      }

      case "BINARY_EXPRESSION":
        return this.checkBinaryExpression(node, scope);

      case "CALL_EXPRESSION":
        return this.checkCallExpression(node, scope);

      case "MEMBER_ACCESS_EXPRESSION":
        return this.checkMemberAccessExpression(node, scope);

      case "STRUCT_LITERAL_EXPRESSION":
        return this.checkStructLiteralExpression(node, scope);

      case "SCOPED_ACCESS_EXPRESSION":
        return Result.failure({ type: "INVALID_CALL_TARGET", ...this.spanForNode(node) });

      default:
        return Result.failure({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  private checkBinaryExpression(node: BinaryExpressionNode, scope: Scope): Result<LumeType, TypecheckerError> {
    const leftType = this.checkExpression(node.left, scope);
    if (leftType.isFailure()) return leftType;

    const rightType = this.checkExpression(node.right, scope);
    if (rightType.isFailure()) return rightType;

    if (this.isNumericOperator(node.operator)) {
      const leftAssignable = this.assertOperatorAssignable(
        node.operator,
        "left",
        NUMBER_TYPE,
        leftType.unwrapOrThrow(),
        this.spanForNode(node.left),
      );
      if (leftAssignable.isFailure()) return leftAssignable;

      const rightAssignable = this.assertOperatorAssignable(
        node.operator,
        "right",
        NUMBER_TYPE,
        rightType.unwrapOrThrow(),
        this.spanForNode(node.right),
      );
      if (rightAssignable.isFailure()) return rightAssignable;

      return Result.success(NUMBER_TYPE);
    }

    if (this.isLogicalOperator(node.operator)) {
      const leftAssignable = this.assertOperatorAssignable(
        node.operator,
        "left",
        BOOLEAN_TYPE,
        leftType.unwrapOrThrow(),
        this.spanForNode(node.left),
      );
      if (leftAssignable.isFailure()) return leftAssignable;

      const rightAssignable = this.assertOperatorAssignable(
        node.operator,
        "right",
        BOOLEAN_TYPE,
        rightType.unwrapOrThrow(),
        this.spanForNode(node.right),
      );
      if (rightAssignable.isFailure()) return rightAssignable;

      return Result.success(BOOLEAN_TYPE);
    }

    if (this.isComparisonOperator(node.operator)) {
      const sameType = this.assertOperatorAssignable(
        node.operator,
        "right",
        leftType.unwrapOrThrow(),
        rightType.unwrapOrThrow(),
        this.spanForNode(node.right),
      );
      if (sameType.isFailure()) return sameType;

      return Result.success(BOOLEAN_TYPE);
    }

    return Result.failure({ type: "EXPECTED_PROGRAM", got: node.type });
  }

  private checkCallExpression(node: CallExpressionNode, scope: Scope): Result<LumeType, TypecheckerError> {
    const target = this.resolveCallable(node.callee, scope);
    if (target.isFailure()) return target;
    const resolved = target.unwrapOrThrow();

    let args = node.args;
    if (resolved.symbol.kind === "method") {
      args = [resolved.receiver, ...node.args].filter((arg): arg is Node => arg !== undefined);
    }

    if (args.length !== resolved.symbol.params.length) {
      return Result.failure({
        type: "WRONG_ARGUMENT_COUNT",
        name: resolved.symbol.displayName,
        expected: resolved.symbol.params.length,
        got: args.length,
        position: node.position,
        length: node.length,
        declarationPosition: resolved.symbol.declarationSpan.position,
        declarationLength: resolved.symbol.declarationSpan.length,
      });
    }

    for (let index = 0; index < args.length; index += 1) {
      const arg = args[index];
      const expected = resolved.symbol.params[index];
      if (!arg || !expected) continue;

      const actual = this.checkExpression(arg, scope);
      if (actual.isFailure()) return actual;
      const assignable = this.assertArgumentAssignable(
        resolved.symbol,
        index,
        expected,
        actual.unwrapOrThrow(),
        this.spanForNode(arg),
      );
      if (assignable.isFailure()) return assignable;
    }

    if (resolved.symbol.kind === "method") {
      node.resolution = { functionId: resolved.symbol.id, type: "METHOD", emittedName: resolved.symbol.emittedName };
    } else if (resolved.symbol.kind === "scoped") {
      node.resolution = { functionId: resolved.symbol.id, type: "SCOPED", emittedName: resolved.symbol.emittedName };
    } else {
      node.resolution = { functionId: resolved.symbol.id, type: "PLAIN", emittedName: resolved.symbol.emittedName };
    }

    return Result.success(resolved.symbol.returnType);
  }

  private resolveCallable(callee: Node, scope: Scope): Result<ResolvedCall, TypecheckerError> {
    if (callee.type === "IDENTIFIER") {
      const symbol = this.lookupFunctionSymbol(this.functionsByKey.get(callee.name));
      if (symbol) return Result.success({ symbol });
      return Result.failure({
        type: "UNKNOWN_FUNCTION",
        name: callee.name,
        kind: "plain",
        position: callee.position,
        length: callee.length,
      });
    }

    if (callee.type === "SCOPED_ACCESS_EXPRESSION") {
      const key = this.scopedAccessKey(callee);
      if (!key) return Result.failure({ type: "INVALID_CALL_TARGET", ...this.spanForNode(callee) });

      const symbol = this.lookupFunctionSymbol(this.functionsByKey.get(key.name));
      if (symbol) return Result.success({ symbol });

      return Result.failure({
        type: "UNKNOWN_FUNCTION",
        name: key.name,
        kind: "scoped",
        position: callee.memberPosition,
        length: callee.memberLength,
      });
    }

    if (callee.type === "MEMBER_ACCESS_EXPRESSION") {
      const receiverType = this.checkExpression(callee.object, scope);
      if (receiverType.isFailure()) return receiverType;

      const receiver = receiverType.unwrapOrThrow();
      if (receiver.kind !== "named") {
        return Result.failure({
          type: "INVALID_RECEIVER",
          receiver: this.formatType(receiver),
          position: callee.memberPosition,
          length: callee.memberLength,
        });
      }

      const typeName = receiver.name;
      const method = this.lookupFunctionSymbol(this.methodsByReceiver.get(typeName)?.get(callee.member));
      if (method) return Result.success({ symbol: method, receiver: callee.object });

      return Result.failure({
        type: "UNKNOWN_FUNCTION",
        name: `${typeName}.${callee.member}`,
        kind: "method",
        receiver: typeName,
        position: callee.memberPosition,
        length: callee.memberLength,
      });
    }

    return Result.failure({ type: "INVALID_CALL_TARGET", ...this.spanForNode(callee) });
  }

  private scopedAccessKey(node: ScopedAccessExpressionNode): { name: string } | undefined {
    if (node.object.type !== "IDENTIFIER") return undefined;
    return { name: `${node.object.name}::${node.member}` };
  }

  private lookupFunctionSymbol(id: FunctionId | undefined): FunctionSymbol | undefined {
    if (!id) return undefined;
    return this.functionSymbols.get(id);
  }

  private createFunctionId(): FunctionId {
    const id: FunctionId = `fn:${this.nextFunctionId}`;
    this.nextFunctionId += 1;
    return id;
  }

  private emittedNameForFunction(functionName: { name: string; namespace?: string }): string {
    return functionName.namespace ? `${functionName.namespace}$${functionName.name}` : functionName.name;
  }

  private checkMemberAccessExpression(
    node: MemberAccessExpressionNode,
    scope: Scope,
  ): Result<LumeType, TypecheckerError> {
    const receiverType = this.checkExpression(node.object, scope);
    if (receiverType.isFailure()) return receiverType;

    const receiver = receiverType.unwrapOrThrow();
    if (receiver.kind !== "named") {
      return Result.failure({
        type: "INVALID_RECEIVER",
        receiver: this.formatType(receiver),
        position: node.memberPosition,
        length: node.memberLength,
      });
    }

    const fields = this.fieldsByType.get(receiver.name);
    if (!fields) {
      return Result.failure({
        type: "INVALID_RECEIVER",
        receiver: this.formatType(receiver),
        position: node.memberPosition,
        length: node.memberLength,
      });
    }

    const field = fields.get(node.member);
    if (!field) {
      return Result.failure({
        type: "UNKNOWN_FIELD",
        field: node.member,
        receiver: receiver.name,
        position: node.memberPosition,
        length: node.memberLength,
      });
    }

    return Result.success(field.type);
  }

  private checkStructLiteralExpression(
    node: StructLiteralExpressionNode,
    scope: Scope,
  ): Result<LumeType, TypecheckerError> {
    const type = this.types.get(node.typeName);
    if (!type || type.builtin) {
      return Result.failure({
        type: "UNKNOWN_TYPE",
        name: node.typeName,
        position: node.typeNamePosition,
        length: node.typeNameLength,
      });
    }

    const declaredFields = this.fieldsByType.get(node.typeName) ?? new Map<string, FieldSymbol>();
    const seen = new Set<string>();
    for (const field of node.fields) {
      if (seen.has(field.name)) {
        return Result.failure({
          type: "DUPLICATE_STRUCT_FIELD",
          name: field.name,
          position: field.namePosition,
          length: field.nameLength,
        });
      }
      seen.add(field.name);

      const declaredField = declaredFields.get(field.name);
      if (!declaredField) {
        return Result.failure({
          type: "UNKNOWN_FIELD",
          field: field.name,
          receiver: node.typeName,
          position: field.namePosition,
          length: field.nameLength,
        });
      }

      const valueType = this.checkExpression(field.value, scope);
      if (valueType.isFailure()) return valueType;
      const assignable = this.assertFieldAssignable(
        node.typeName,
        field.name,
        declaredField,
        valueType.unwrapOrThrow(),
        this.spanForNode(field.value),
      );
      if (assignable.isFailure()) return assignable;
    }

    for (const [fieldName, field] of declaredFields) {
      if (seen.has(fieldName)) continue;
      return Result.failure({
        type: "MISSING_STRUCT_FIELD",
        name: fieldName,
        structName: node.typeName,
        position: node.typeNamePosition,
        length: node.typeNameLength,
        declarationPosition: field.position,
        declarationLength: field.length,
      });
    }

    return Result.success(type.type);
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
    const type = this.types.get(annotation.name);
    if (type) return Result.success(type.type);

    return Result.failure({
      type: "UNKNOWN_TYPE",
      name: annotation.name,
      position: annotation.position,
      length: annotation.length,
    });
  }

  private resolveReturnType(returnType: ReturnType): Result<LumeType, TypecheckerError> {
    const inner = this.resolveTypeAnnotation(returnType.inner);
    if (inner.isFailure()) return inner;

    switch (returnType.kind) {
      case "Plain":
        return inner;

      case "Option":
        return Result.success({ kind: "option", inner: inner.unwrapOrThrow() });

      case "Result": {
        const error = this.resolveTypeAnnotation(returnType.error);
        if (error.isFailure()) return error;

        return Result.success({
          kind: "result",
          inner: inner.unwrapOrThrow(),
          error: error.unwrapOrThrow(),
        });
      }
    }
  }

  private assertReturnAssignable(
    symbol: FunctionSymbol,
    actual: LumeType,
    span: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (this.isSameType(symbol.returnType, actual)) return Result.success(undefined);

    return Result.failure({
      type: "RETURN_TYPE_MISMATCH",
      functionName: symbol.displayName,
      expected: this.formatType(symbol.returnType),
      got: this.formatType(actual),
      position: span.position,
      length: span.length,
      declarationPosition: symbol.declarationSpan.position,
      declarationLength: symbol.declarationSpan.length,
    });
  }

  private assertVariableAssignable(
    name: string,
    expected: LumeType,
    actual: LumeType,
    valueSpan: { position: number; length: number },
    annotationSpan: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (this.isSameType(expected, actual)) return Result.success(undefined);

    return Result.failure({
      type: "VARIABLE_TYPE_MISMATCH",
      name,
      expected: this.formatType(expected),
      got: this.formatType(actual),
      position: valueSpan.position,
      length: valueSpan.length,
      annotationPosition: annotationSpan.position,
      annotationLength: annotationSpan.length,
    });
  }

  private assertAssignmentAssignable(
    target: AssignmentTarget,
    actual: LumeType,
    valueSpan: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (this.isSameType(target.type, actual)) return Result.success(undefined);

    return Result.failure({
      type: "ASSIGNMENT_TYPE_MISMATCH",
      target: target.name,
      expected: this.formatType(target.type),
      got: this.formatType(actual),
      position: valueSpan.position,
      length: valueSpan.length,
      declarationPosition: target.declarationSpan.position,
      declarationLength: target.declarationSpan.length,
    });
  }

  private assertArgumentAssignable(
    symbol: FunctionSymbol,
    argumentIndex: number,
    parameter: ParameterSymbol,
    actual: LumeType,
    span: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (this.isSameType(parameter.type, actual)) return Result.success(undefined);

    return Result.failure({
      type: "ARGUMENT_TYPE_MISMATCH",
      functionName: symbol.displayName,
      argumentIndex,
      parameterName: parameter.name,
      expected: this.formatType(parameter.type),
      got: this.formatType(actual),
      position: span.position,
      length: span.length,
      parameterPosition: parameter.span.position,
      parameterLength: parameter.span.length,
    });
  }

  private assertFieldAssignable(
    structName: string,
    fieldName: string,
    field: FieldSymbol,
    actual: LumeType,
    span: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (this.isSameType(field.type, actual)) return Result.success(undefined);

    return Result.failure({
      type: "FIELD_TYPE_MISMATCH",
      structName,
      fieldName,
      expected: this.formatType(field.type),
      got: this.formatType(actual),
      position: span.position,
      length: span.length,
      fieldPosition: field.position,
      fieldLength: field.length,
    });
  }

  private assertConditionAssignable(
    construct: "if",
    expected: LumeType,
    actual: LumeType,
    span: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (this.isSameType(expected, actual)) return Result.success(undefined);

    return Result.failure({
      type: "CONDITION_TYPE_MISMATCH",
      construct,
      expected: this.formatType(expected),
      got: this.formatType(actual),
      position: span.position,
      length: span.length,
    });
  }

  private assertOperatorAssignable(
    operator: string,
    side: "left" | "right" | "operand",
    expected: LumeType,
    actual: LumeType,
    span: { position: number; length: number },
  ): Result<void, TypecheckerError> {
    if (this.isSameType(expected, actual)) return Result.success(undefined);

    return Result.failure({
      type: "OPERATOR_TYPE_MISMATCH",
      operator,
      side,
      expected: this.formatType(expected),
      got: this.formatType(actual),
      position: span.position,
      length: span.length,
    });
  }

  private isSameType(left: LumeType, right: LumeType): boolean {
    if (left.kind !== right.kind) return false;

    switch (left.kind) {
      case "named":
        return right.kind === "named" && left.name === right.name;

      case "option":
        return right.kind === "option" && this.isSameType(left.inner, right.inner);

      case "result":
        return (
          right.kind === "result" &&
          this.isSameType(left.inner, right.inner) &&
          this.isSameType(left.error, right.error)
        );
    }
  }

  private formatType(type: LumeType): string {
    switch (type.kind) {
      case "named":
        return type.name;

      case "option":
        return `Option<${this.formatType(type.inner)}>`;

      case "result":
        return `Result<${this.formatType(type.inner)}, ${this.formatType(type.error)}>`;
    }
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

      case "CALL_EXPRESSION":
        return { position: node.position, length: node.length };

      case "SCOPED_ACCESS_EXPRESSION":
      case "MEMBER_ACCESS_EXPRESSION": {
        const object = this.spanForNode(node.object);
        return { position: object.position, length: node.memberPosition + node.memberLength - object.position };
      }

      case "STRUCT_LITERAL_EXPRESSION":
        return { position: node.typeNamePosition, length: node.typeNameLength };

      case "VARIABLE_DECLARATION":
        return this.spanForVariableDeclaration(node);

      case "ASSIGNMENT_STATEMENT":
        return this.spanForAssignmentStatement(node);

      case "TYPE_DECLARATION":
        return { position: node.namePosition, length: node.nameLength };

      case "TYPE_FIELD":
        return { position: node.namePosition, length: node.nameLength };

      case "FUNCTION_DECLARATION":
        return { position: node.namePosition, length: node.nameLength };

      case "FUNCTION_PARAMETER":
        return { position: node.namePosition, length: node.nameLength };

      case "RETURN_STATEMENT":
        return { position: node.position, length: node.length };

      case "EXPRESSION_STATEMENT":
        return this.spanForNode(node.value);

      case "STRUCT_LITERAL_FIELD":
        return { position: node.namePosition, length: node.nameLength };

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

  private spanForAssignmentStatement(node: AssignmentStatementNode): { position: number; length: number } {
    const target = this.spanForNode(node.target);
    const value = this.spanForNode(node.value);
    return { position: target.position, length: value.position + value.length - target.position };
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

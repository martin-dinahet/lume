import { err, ok, type Result } from "@punpun-dev/ts-result";
import {
  BOOLEAN_TYPE,
  NUMBER_TYPE,
  STRING_TYPE,
  VOID_TYPE,
  formatType,
  isKnownType,
  isTypeAssignable,
  isTypeEqual,
  isVoidType,
  type FnParam,
  type Node,
  type TypeReference,
} from "../../ast";
import { STDLIB_FUNCTIONS, doesTypeImplementTrait } from "../../stdlib";
import { BOOLEAN_OPERATORS, COMPARISON_OPERATORS, NUMBER_OPERATORS } from "../constants/operators";
import type { FunctionSignature } from "../types/function-signature";
import type { TypecheckerError } from "../types/typechecker-error";

export function typecheck(ast: Node): Result<Node, TypecheckerError> {
  const functions = new Map<string, FunctionSignature>();

  for (const fn of STDLIB_FUNCTIONS) {
    functions.set(fn.name, {
      name: fn.name,
      qualifiedName: fn.qualifiedName,
      params: fn.params.map((param) => ({
        name: param.name,
        valueType: param.valueType,
        trait: param.trait,
        variadic: param.variadic,
        minCount: param.minCount,
      })),
      returnType: fn.returnType,
      kind: "native",
    });
  }

  function collectFunctionSignatures(nodes: Node[]): Result<void, TypecheckerError> {
    for (const node of nodes) {
      if (node.type !== "FN_DECLARATION") return err({ type: "TOP_LEVEL_STATEMENT", got: node.type });

      if (functions.has(node.name)) return err({ type: "DUPLICATE_FUNCTION", name: node.name });

      if (STDLIB_FUNCTIONS.some((fn) => fn.nativeName === node.name)) {
        return err({ type: "RESERVED_NATIVE_NAME", name: node.name });
      }

      const returnType = validateReturnType(node.name, node.returnType);
      if (returnType.isErr()) return returnType;

      const params = validateParams(node.name, node.params);
      if (params.isErr()) return params;

      functions.set(node.name, {
        name: node.name,
        qualifiedName: node.name,
        params: node.params.map((param) => ({ name: param.name, valueType: param.valueType })),
        returnType: node.returnType,
        kind: "user",
      });
    }

    return ok(undefined);
  }

  function validateReturnType(functionName: string, returnType: TypeReference): Result<void, TypecheckerError> {
    if (isKnownType(returnType)) return ok(undefined);

    return err({ type: "UNSUPPORTED_RETURN_TYPE", functionName, returnType: formatType(returnType) });
  }

  function validateParams(functionName: string, params: FnParam[]): Result<void, TypecheckerError> {
    const names = new Set<string>();

    for (const param of params) {
      if (names.has(param.name)) return err({ type: "DUPLICATE_PARAMETER", functionName, parameterName: param.name });

      if (!isKnownType(param.valueType) || isVoidType(param.valueType)) {
        return err({
          type: "UNSUPPORTED_PARAMETER_TYPE",
          functionName,
          parameterName: param.name,
          parameterType: formatType(param.valueType),
        });
      }

      names.add(param.name);
    }

    return ok(undefined);
  }

  function validateMainFunction(): Result<void, TypecheckerError> {
    const main = functions.get("main");
    if (!main || main.kind !== "user") return err({ type: "MISSING_MAIN_FUNCTION" });

    if (main.params.length > 0) return err({ type: "INVALID_MAIN_SIGNATURE", reason: "main must not take parameters" });
    if (!isTypeEqual(main.returnType, VOID_TYPE)) {
      return err({ type: "INVALID_MAIN_SIGNATURE", reason: "main must return Void" });
    }

    return ok(undefined);
  }

  function checkStatement(
    node: Node,
    currentFunction: FunctionSignature | null,
    locals: Map<string, TypeReference>,
  ): Result<void, TypecheckerError> {
    switch (node.type) {
      case "PROGRAM": {
        for (const statement of node.body) {
          const checked = checkStatement(statement, currentFunction, locals);
          if (checked.isErr()) return checked;
        }

        return ok(undefined);
      }

      case "FN_DECLARATION": {
        const signature = functions.get(node.name);
        if (!signature) return err({ type: "UNKNOWN_FUNCTION", name: node.name });

        const functionLocals = new Map<string, TypeReference>();
        for (const param of node.params) functionLocals.set(param.name, param.valueType);

        for (const statement of node.body) {
          const checked = checkStatement(statement, signature, functionLocals);
          if (checked.isErr()) return checked;
        }

        if (!isVoidType(signature.returnType) && !hasReturnStatement(node.body)) {
          return err({ type: "MISSING_RETURN", functionName: node.name, expected: formatType(signature.returnType) });
        }

        return ok(undefined);
      }

      case "RETURN_STATEMENT": {
        if (!currentFunction) return err({ type: "RETURN_OUTSIDE_FUNCTION" });

        const valueType = checkExpression(node.value, locals);
        if (valueType.isErr()) return valueType;

        if (!isTypeAssignable(currentFunction.returnType, valueType.unwrap())) {
          return err({
            type: "RETURN_TYPE_MISMATCH",
            functionName: currentFunction.name,
            expected: formatType(currentFunction.returnType),
            got: formatType(valueType.unwrap()),
          });
        }

        return ok(undefined);
      }

      case "EXPRESSION_STATEMENT": {
        const valueType = checkExpression(node.value, locals);
        if (valueType.isErr()) return valueType;

        return ok(undefined);
      }

      default: {
        const valueType = checkExpression(node, locals);
        if (valueType.isErr()) return valueType;

        return ok(undefined);
      }
    }
  }

  function checkExpression(node: Node, locals: Map<string, TypeReference>): Result<TypeReference, TypecheckerError> {
    switch (node.type) {
      case "NUMBER_LITERAL":
        return ok(NUMBER_TYPE);

      case "STRING_LITERAL":
        return ok(STRING_TYPE);

      case "IDENTIFIER": {
        const localType = locals.get(node.name);
        return localType ? ok(localType) : err({ type: "UNKNOWN_IDENTIFIER", name: node.name });
      }

      case "CALL_EXPRESSION":
        return checkCallExpression(node, locals);

      case "BINARY_EXPRESSION":
        return checkBinaryExpression(node, locals);

      default:
        return err({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  function checkCallExpression(
    node: Extract<Node, { type: "CALL_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
  ): Result<TypeReference, TypecheckerError> {
    const signature = functions.get(node.callee);
    if (!signature) return err({ type: "UNKNOWN_FUNCTION", name: node.callee });

    const variadicParam = signature.params.find((param) => param.variadic);
    if (variadicParam) {
      const minCount = variadicParam.minCount ?? 0;
      if (node.args.length < minCount) {
        return err({
          type: "ARGUMENT_COUNT_MISMATCH",
          functionName: node.callee,
          expected: minCount,
          got: node.args.length,
        });
      }

      for (const arg of node.args) {
        const argType = checkExpression(arg, locals);
        if (argType.isErr()) return argType;

        const assignable = isParamAssignable(variadicParam, argType.unwrap());
        if (assignable.isErr()) return assignable;

        if (!assignable.unwrap()) {
          return err({
            type: "ARGUMENT_TYPE_MISMATCH",
            functionName: node.callee,
            parameterName: variadicParam.name,
            expected: formatParamType(variadicParam),
            got: formatType(argType.unwrap()),
          });
        }
      }

      return ok(signature.returnType);
    }

    if (signature.params.length !== node.args.length) {
      return err({
        type: "ARGUMENT_COUNT_MISMATCH",
        functionName: node.callee,
        expected: signature.params.length,
        got: node.args.length,
      });
    }

    for (const [index, arg] of node.args.entries()) {
      const argType = checkExpression(arg, locals);
      if (argType.isErr()) return argType;

      const param = signature.params[index];
      if (!param) {
        return err({
          type: "ARGUMENT_COUNT_MISMATCH",
          functionName: node.callee,
          expected: signature.params.length,
          got: node.args.length,
        });
      }

      const assignable = isParamAssignable(param, argType.unwrap());
      if (assignable.isErr()) return assignable;

      if (!assignable.unwrap()) {
        return err({
          type: "ARGUMENT_TYPE_MISMATCH",
          functionName: node.callee,
          parameterName: param.name,
          expected: formatParamType(param),
          got: formatType(argType.unwrap()),
        });
      }
    }

    return ok(signature.returnType);
  }

  function isParamAssignable(
    param: FunctionSignature["params"][number],
    actual: TypeReference,
  ): Result<boolean, TypecheckerError> {
    if (param.trait) return ok(doesTypeImplementTrait(actual, param.trait));
    if (param.valueType) return ok(isTypeAssignable(param.valueType, actual));

    return err({
      type: "INVALID_FUNCTION_SIGNATURE",
      functionName: "<internal>",
      parameterName: param.name,
    });
  }

  function formatParamType(param: FunctionSignature["params"][number]): string {
    if (param.trait) return param.trait.qualifiedName;
    if (param.valueType) return formatType(param.valueType);

    return "<invalid>";
  }

  function checkBinaryExpression(
    node: Extract<Node, { type: "BINARY_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
  ): Result<TypeReference, TypecheckerError> {
    const left = checkExpression(node.left, locals);
    if (left.isErr()) return left;

    const right = checkExpression(node.right, locals);
    if (right.isErr()) return right;

    const leftType = left.unwrap();
    const rightType = right.unwrap();

    if (node.operator === "+" && isTypeEqual(leftType, STRING_TYPE) && isTypeEqual(rightType, STRING_TYPE))
      return ok(STRING_TYPE);
    if (node.operator === "+" && isTypeEqual(leftType, NUMBER_TYPE) && isTypeEqual(rightType, NUMBER_TYPE))
      return ok(NUMBER_TYPE);

    if (NUMBER_OPERATORS.has(node.operator)) {
      if (isTypeEqual(leftType, NUMBER_TYPE) && isTypeEqual(rightType, NUMBER_TYPE)) return ok(NUMBER_TYPE);
      return invalidOperands(node.operator, leftType, rightType);
    }

    if (COMPARISON_OPERATORS.has(node.operator)) {
      if (isTypeEqual(leftType, rightType)) return ok(BOOLEAN_TYPE);
      return invalidOperands(node.operator, leftType, rightType);
    }

    if (BOOLEAN_OPERATORS.has(node.operator)) {
      if (isTypeEqual(leftType, BOOLEAN_TYPE) && isTypeEqual(rightType, BOOLEAN_TYPE)) return ok(BOOLEAN_TYPE);
      return invalidOperands(node.operator, leftType, rightType);
    }

    return invalidOperands(node.operator, leftType, rightType);
  }

  function invalidOperands(
    operator: string,
    left: TypeReference,
    right: TypeReference,
  ): Result<TypeReference, TypecheckerError> {
    return err({ type: "INVALID_BINARY_OPERANDS", operator, left: formatType(left), right: formatType(right) });
  }

  function hasReturnStatement(body: Node[]): boolean {
    return body.some((statement) => statement.type === "RETURN_STATEMENT");
  }

  if (ast.type !== "PROGRAM") return err({ type: "EXPECTED_PROGRAM", got: ast.type });

  const signatures = collectFunctionSignatures(ast.body);
  if (signatures.isErr()) return signatures;

  const main = validateMainFunction();
  if (main.isErr()) return main;

  for (const statement of ast.body) {
    const checked = checkStatement(statement, null, new Map());
    if (checked.isErr()) return checked;
  }

  return ok(ast);
}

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
  optionType,
  resultType,
  type EnumVariant,
  type FnParam,
  type ImplMethod,
  type Node,
  type StructField,
  type TypeReference,
} from "../../ast";
import {
  ERROR_TRAIT,
  STDLIB_FUNCTIONS,
  doesTypeImplementTrait,
  getStdlibMethod,
  type TraitImplementation,
} from "../../stdlib";
import { BOOLEAN_OPERATORS, COMPARISON_OPERATORS, NUMBER_OPERATORS } from "../constants/operators";
import type { FunctionSignature } from "../types/function-signature";
import type { TypecheckerError } from "../types/typechecker-error";

export function typecheck(ast: Node): Result<Node, TypecheckerError> {
  const functions = new Map<string, FunctionSignature>();
  const structs = new Map<string, StructField[]>();
  const enums = new Map<string, EnumVariant[]>();
  const methods = new Map<string, FunctionSignature>();
  const traitImplementations: TraitImplementation[] = [];
  const knownNamedTypes = new Set<string>();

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
      errorType: undefined,
      optionType: undefined,
      kind: "native",
    });
  }

  function collectStructs(nodes: Node[]): Result<void, TypecheckerError> {
    for (const node of nodes) {
      if (node.type !== "STRUCT_DECLARATION") continue;

      if (structs.has(node.name) || enums.has(node.name) || functions.has(node.name))
        return err({ type: "DUPLICATE_STRUCT", name: node.name });

      const fieldNames = new Set<string>();
      for (const field of node.fields) {
        if (fieldNames.has(field.name)) {
          return err({ type: "DUPLICATE_STRUCT_FIELD", structName: node.name, fieldName: field.name });
        }

        fieldNames.add(field.name);
      }

      structs.set(node.name, node.fields);
      knownNamedTypes.add(node.name);
    }

    return ok(undefined);
  }

  function collectEnums(nodes: Node[]): Result<void, TypecheckerError> {
    for (const node of nodes) {
      if (node.type !== "ENUM_DECLARATION") continue;

      if (structs.has(node.name) || enums.has(node.name) || functions.has(node.name))
        return err({ type: "DUPLICATE_ENUM", name: node.name });

      const variantNames = new Set<string>();
      for (const variant of node.variants) {
        if (variantNames.has(variant.name)) {
          return err({ type: "DUPLICATE_ENUM_VARIANT", enumName: node.name, variantName: variant.name });
        }

        variantNames.add(variant.name);
      }

      enums.set(node.name, node.variants);
      knownNamedTypes.add(node.name);
    }

    return ok(undefined);
  }

  function validateStructFields(): Result<void, TypecheckerError> {
    for (const [structName, fields] of structs) {
      for (const field of fields) {
        if (!isKnownType(field.valueType, knownNamedTypes) || isVoidType(field.valueType)) {
          return err({
            type: "UNSUPPORTED_FIELD_TYPE",
            structName,
            fieldName: field.name,
            fieldType: formatType(field.valueType),
          });
        }
      }
    }

    return ok(undefined);
  }

  function validateEnumVariants(): Result<void, TypecheckerError> {
    for (const [enumName, variants] of enums) {
      for (const variant of variants) {
        if (
          variant.payloadType &&
          (!isKnownType(variant.payloadType, knownNamedTypes) || isVoidType(variant.payloadType))
        ) {
          return err({
            type: "UNSUPPORTED_FIELD_TYPE",
            structName: enumName,
            fieldName: variant.name,
            fieldType: formatType(variant.payloadType),
          });
        }
      }
    }

    return ok(undefined);
  }

  function collectTraitImplementations(nodes: Node[]): Result<void, TypecheckerError> {
    const seen = new Set<string>();

    for (const node of nodes) {
      if (node.type !== "IMPL_DECLARATION") continue;

      if (node.traitName !== ERROR_TRAIT.name) return err({ type: "UNKNOWN_TRAIT", name: node.traitName });
      if (!isKnownType(node.targetType, knownNamedTypes) || isVoidType(node.targetType)) {
        return err({
          type: "INVALID_IMPL_TARGET",
          traitName: node.traitName,
          targetType: formatType(node.targetType),
        });
      }

      const key = `${node.traitName}:${formatType(node.targetType)}`;
      if (seen.has(key))
        return err({ type: "DUPLICATE_IMPL", traitName: node.traitName, targetType: formatType(node.targetType) });

      seen.add(key);
      traitImplementations.push({ trait: ERROR_TRAIT, targetType: node.targetType });
    }

    return ok(undefined);
  }

  function collectImplMethods(nodes: Node[]): Result<void, TypecheckerError> {
    for (const node of nodes) {
      if (node.type !== "IMPL_BLOCK") continue;

      if (
        node.targetType.type !== "NAMED_TYPE" ||
        (!structs.has(node.targetType.name) && !enums.has(node.targetType.name))
      ) {
        return err({ type: "INVALID_IMPL_TARGET", traitName: "<inherent>", targetType: formatType(node.targetType) });
      }

      const typeName = formatType(node.targetType);
      for (const method of node.methods) {
        const key = methodKey(typeName, method.name, method.isStatic);
        if (methods.has(key) || methods.has(methodKey(typeName, method.name, !method.isStatic))) {
          return err({ type: "DUPLICATE_METHOD", typeName, methodName: method.name });
        }

        const validated = validateImplMethod(typeName, method);
        if (validated.isErr()) return validated;

        const params = method.params.map((param) => ({ name: param.name, valueType: param.valueType }));
        methods.set(key, {
          name: method.name,
          qualifiedName: `${typeName}${method.isStatic ? "::" : "."}${method.name}`,
          params,
          returnType: method.returnType,
          errorType: method.errorType,
          optionType: method.optionType,
          kind: "method",
        });
      }
    }

    return ok(undefined);
  }

  function validateImplMethod(typeName: string, method: ImplMethod): Result<void, TypecheckerError> {
    if (!method.isStatic) {
      const self = method.params[0];
      if (!self || self.name !== "self") {
        return err({ type: "INVALID_METHOD_RECEIVER", typeName, methodName: method.name });
      }

      self.valueType = { type: "NAMED_TYPE", name: typeName };
      if (method.params.slice(1).some((param) => param.name === "self")) {
        return err({ type: "INVALID_METHOD_RECEIVER", typeName, methodName: method.name });
      }
    } else if (method.params.some((param) => param.name === "self")) {
      return err({ type: "INVALID_METHOD_RECEIVER", typeName, methodName: method.name });
    }

    const returnType = validateReturnType(method.name, method.returnType);
    if (returnType.isErr()) return returnType;

    if (method.errorType) {
      const errorType = validateErrorType(method.name, method.errorType);
      if (errorType.isErr()) return errorType;
    }

    if (method.optionType && isVoidType(method.optionType)) {
      return err({
        type: "UNSUPPORTED_RETURN_TYPE",
        functionName: method.name,
        returnType: `${formatType(method.returnType)} ?`,
      });
    }

    const params = validateParams(method.name, method.isStatic ? method.params : method.params.slice(1));
    if (params.isErr()) return params;

    return ok(undefined);
  }

  function methodKey(typeName: string, methodName: string, isStatic: boolean): string {
    return `${isStatic ? "static" : "instance"}:${typeName}:${methodName}`;
  }

  function methodNativeName(typeName: string, methodName: string, isStatic: boolean): string {
    return `__ls_${isStatic ? "static" : "method"}_${sanitizeIdentifier(typeName)}_${methodName}`;
  }

  function sanitizeIdentifier(value: string): string {
    return value.replace(/[^a-zA-Z0-9_]/g, "_");
  }

  function collectFunctionSignatures(nodes: Node[]): Result<void, TypecheckerError> {
    for (const node of nodes) {
      if (node.type !== "FN_DECLARATION") continue;

      if (functions.has(node.name)) return err({ type: "DUPLICATE_FUNCTION", name: node.name });
      if (structs.has(node.name)) return err({ type: "DUPLICATE_FUNCTION", name: node.name });
      if (enums.has(node.name)) return err({ type: "DUPLICATE_FUNCTION", name: node.name });

      if (STDLIB_FUNCTIONS.some((fn) => fn.nativeName === node.name)) {
        return err({ type: "RESERVED_NATIVE_NAME", name: node.name });
      }

      const returnType = validateReturnType(node.name, node.returnType);
      if (returnType.isErr()) return returnType;

      if (node.errorType) {
        const errorType = validateErrorType(node.name, node.errorType);
        if (errorType.isErr()) return errorType;
      }

      if (node.optionType && isVoidType(node.optionType)) {
        return err({
          type: "UNSUPPORTED_RETURN_TYPE",
          functionName: node.name,
          returnType: `${formatType(node.returnType)} ?`,
        });
      }

      const params = validateParams(node.name, node.params);
      if (params.isErr()) return params;

      functions.set(node.name, {
        name: node.name,
        qualifiedName: node.name,
        params: node.params.map((param) => ({ name: param.name, valueType: param.valueType })),
        returnType: node.returnType,
        errorType: node.errorType,
        optionType: node.optionType,
        kind: "user",
      });
    }

    return ok(undefined);
  }

  function validateReturnType(functionName: string, returnType: TypeReference): Result<void, TypecheckerError> {
    if (isKnownType(returnType, knownNamedTypes)) return ok(undefined);

    return err({ type: "UNSUPPORTED_RETURN_TYPE", functionName, returnType: formatType(returnType) });
  }

  function validateErrorType(functionName: string, errorType: TypeReference): Result<void, TypecheckerError> {
    if (!isKnownType(errorType, knownNamedTypes)) {
      return err({ type: "UNSUPPORTED_RETURN_TYPE", functionName, returnType: formatType(errorType) });
    }

    if (doesTypeImplementTrait(errorType, ERROR_TRAIT, traitImplementations)) return ok(undefined);

    return err({ type: "INVALID_ERROR_TYPE", functionName, errorType: formatType(errorType) });
  }

  function validateParams(functionName: string, params: FnParam[]): Result<void, TypecheckerError> {
    const names = new Set<string>();

    for (const param of params) {
      if (names.has(param.name)) return err({ type: "DUPLICATE_PARAMETER", functionName, parameterName: param.name });

      if (!isKnownType(param.valueType, knownNamedTypes) || isVoidType(param.valueType)) {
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
    if (main.errorType) return err({ type: "INVALID_MAIN_SIGNATURE", reason: "main must not be fallible" });
    if (main.optionType) return err({ type: "INVALID_MAIN_SIGNATURE", reason: "main must not be optional" });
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
          if (
            statement.type !== "FN_DECLARATION" &&
            statement.type !== "STRUCT_DECLARATION" &&
            statement.type !== "ENUM_DECLARATION" &&
            statement.type !== "IMPL_DECLARATION" &&
            statement.type !== "IMPL_BLOCK"
          ) {
            return err({ type: "TOP_LEVEL_STATEMENT", got: statement.type });
          }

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
          if (
            statement.type === "FN_DECLARATION" ||
            statement.type === "STRUCT_DECLARATION" ||
            statement.type === "ENUM_DECLARATION" ||
            statement.type === "IMPL_DECLARATION" ||
            statement.type === "IMPL_BLOCK"
          ) {
            return err({ type: "TOP_LEVEL_STATEMENT", got: statement.type });
          }

          const checked = checkStatement(statement, signature, functionLocals);
          if (checked.isErr()) return checked;
        }

        if (!isVoidType(signature.returnType) && !hasReturnStatement(node.body)) {
          return err({ type: "MISSING_RETURN", functionName: node.name, expected: formatSignatureReturn(signature) });
        }

        return ok(undefined);
      }

      case "STRUCT_DECLARATION":
      case "ENUM_DECLARATION":
      case "IMPL_DECLARATION":
        return ok(undefined);

      case "IMPL_BLOCK": {
        const typeName = formatType(node.targetType);
        for (const method of node.methods) {
          const signature = methods.get(methodKey(typeName, method.name, method.isStatic));
          if (!signature) return err({ type: "UNKNOWN_METHOD", receiverType: typeName, methodName: method.name });

          const methodLocals = new Map<string, TypeReference>();
          for (const param of signature.params) {
            if (param.valueType) methodLocals.set(param.name, param.valueType);
          }

          for (const statement of method.body) {
            const checked = checkStatement(statement, signature, methodLocals);
            if (checked.isErr()) return checked;
          }

          if (!isVoidType(signature.returnType) && !hasReturnStatement(method.body)) {
            return err({
              type: "MISSING_RETURN",
              functionName: signature.qualifiedName,
              expected: formatSignatureReturn(signature),
            });
          }
        }

        return ok(undefined);
      }

      case "RETURN_STATEMENT": {
        if (!currentFunction) return err({ type: "RETURN_OUTSIDE_FUNCTION" });

        const optionInnerType = getFunctionOptionInnerType(currentFunction);
        if (optionInnerType) {
          return checkOptionReturn(currentFunction, optionInnerType, node.value, locals);
        }

        const resultTypes = getFunctionResultTypes(currentFunction);
        if (resultTypes)
          return checkResultReturn(currentFunction, resultTypes.okType, resultTypes.errorType, node.value, locals);

        const valueType = checkExpression(node.value, locals, currentFunction);
        if (valueType.isErr()) return valueType;

        if (!isTypeAssignable(currentFunction.returnType, valueType.unwrap())) {
          return err({
            type: "RETURN_TYPE_MISMATCH",
            functionName: currentFunction.name,
            expected: formatSignatureReturn(currentFunction),
            got: formatType(valueType.unwrap()),
          });
        }

        return ok(undefined);
      }

      case "VARIABLE_DECLARATION": {
        if (locals.has(node.name)) return err({ type: "DUPLICATE_LOCAL", name: node.name });

        const valueType = checkExpression(node.value, locals, currentFunction);
        if (valueType.isErr()) return valueType;

        locals.set(node.name, valueType.unwrap());
        return ok(undefined);
      }

      case "IF_STATEMENT": {
        const conditionType = checkExpression(node.condition, locals, currentFunction);
        if (conditionType.isErr()) return conditionType;

        if (!isTypeEqual(conditionType.unwrap(), BOOLEAN_TYPE)) {
          return err({
            type: "INVALID_BINARY_OPERANDS",
            operator: "if",
            left: formatType(conditionType.unwrap()),
            right: "Boolean",
          });
        }

        const thenLocals = new Map(locals);
        for (const statement of node.thenBody) {
          const checked = checkStatement(statement, currentFunction, thenLocals);
          if (checked.isErr()) return checked;
        }

        const elseLocals = new Map(locals);
        for (const statement of node.elseBody ?? []) {
          const checked = checkStatement(statement, currentFunction, elseLocals);
          if (checked.isErr()) return checked;
        }

        return ok(undefined);
      }

      case "MATCH_STATEMENT": {
        const valueType = checkExpression(node.value, locals, currentFunction);
        if (valueType.isErr()) return valueType;

        const matchedType = valueType.unwrap();
        if (matchedType.type === "GENERIC_TYPE" && matchedType.name === "Option" && matchedType.args.length === 1) {
          return checkOptionMatchStatement(node.arms, matchedType.args[0] as TypeReference, locals, currentFunction);
        }

        if (matchedType.type === "NAMED_TYPE" && enums.has(matchedType.name)) {
          return checkEnumMatchStatement(node.arms, matchedType.name, locals, currentFunction);
        }

        return err({ type: "MATCH_NON_OPTION", got: formatType(matchedType) });
      }

      case "EXPRESSION_STATEMENT": {
        const valueType = checkExpression(node.value, locals, currentFunction);
        if (valueType.isErr()) return valueType;

        return ok(undefined);
      }

      default: {
        const valueType = checkExpression(node, locals, currentFunction);
        if (valueType.isErr()) return valueType;

        return ok(undefined);
      }
    }
  }

  function checkExpression(
    node: Node,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    switch (node.type) {
      case "NUMBER_LITERAL":
        return ok(NUMBER_TYPE);

      case "STRING_LITERAL":
        return ok(STRING_TYPE);

      case "IDENTIFIER": {
        const localType = locals.get(node.name);
        return localType ? ok(localType) : err({ type: "UNKNOWN_IDENTIFIER", name: node.name });
      }

      case "OK_LITERAL":
        return checkOkLiteral(node, locals, currentFunction);

      case "ERR_LITERAL":
        return checkErrLiteral(node, locals, currentFunction);

      case "SOME_LITERAL":
        return checkSomeLiteral(node, locals, currentFunction);

      case "NONE_LITERAL":
        return err({ type: "NONE_OUTSIDE_OPTION" });

      case "CALL_EXPRESSION":
        return checkCallExpression(node, locals, currentFunction);

      case "STATIC_CALL_EXPRESSION":
        return checkStaticCallExpression(node, locals, currentFunction);

      case "ENUM_VARIANT_EXPRESSION":
        return checkEnumVariantExpression(node, locals, currentFunction);

      case "METHOD_CALL_EXPRESSION":
        return checkMethodCallExpression(node, locals, currentFunction);

      case "FIELD_ACCESS_EXPRESSION":
        return checkFieldAccessExpression(node, locals, currentFunction);

      case "STRUCT_LITERAL":
        return checkStructLiteral(node, locals, currentFunction);

      case "MATCH_EXPRESSION":
        return checkMatchExpression(node, locals, currentFunction);

      case "PROPAGATE_EXPRESSION":
        return checkPropagateExpression(node, locals, currentFunction);

      case "BINARY_EXPRESSION":
        return checkBinaryExpression(node, locals, currentFunction);

      default:
        return err({ type: "EXPECTED_PROGRAM", got: node.type });
    }
  }

  function checkCallExpression(
    node: Extract<Node, { type: "CALL_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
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
        const argType = checkExpression(arg, locals, currentFunction);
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
      const argType = checkExpression(arg, locals, currentFunction);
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

    if (signature.errorType) return ok(resultType(signature.returnType, signature.errorType));
    if (signature.optionType) return ok(optionType(signature.returnType));

    return ok(signature.returnType);
  }

  function checkArguments(
    signature: Pick<FunctionSignature, "qualifiedName" | "params">,
    args: Node[],
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<void, TypecheckerError> {
    if (signature.params.length !== args.length) {
      return err({
        type: "ARGUMENT_COUNT_MISMATCH",
        functionName: signature.qualifiedName,
        expected: signature.params.length,
        got: args.length,
      });
    }

    for (const [index, arg] of args.entries()) {
      const argType = checkExpression(arg, locals, currentFunction);
      if (argType.isErr()) return argType;

      const param = signature.params[index];
      if (!param?.valueType) {
        return err({
          type: "ARGUMENT_COUNT_MISMATCH",
          functionName: signature.qualifiedName,
          expected: signature.params.length,
          got: args.length,
        });
      }

      if (!isTypeAssignable(param.valueType, argType.unwrap())) {
        return err({
          type: "ARGUMENT_TYPE_MISMATCH",
          functionName: signature.qualifiedName,
          parameterName: param.name,
          expected: formatType(param.valueType),
          got: formatType(argType.unwrap()),
        });
      }
    }

    return ok(undefined);
  }

  function checkOkLiteral(
    node: Extract<Node, { type: "OK_LITERAL" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const valueType = checkExpression(node.value, locals, currentFunction);
    if (valueType.isErr()) return valueType;

    const resultTypes = currentFunction ? getFunctionResultTypes(currentFunction) : undefined;
    if (resultTypes) return ok(resultType(valueType.unwrap(), resultTypes.errorType));
    return err({ type: "UNKNOWN_FUNCTION", name: "Ok" });
  }

  function checkErrLiteral(
    node: Extract<Node, { type: "ERR_LITERAL" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const valueType = checkExpression(node.value, locals, currentFunction);
    if (valueType.isErr()) return valueType;

    const resultTypes = currentFunction ? getFunctionResultTypes(currentFunction) : undefined;
    if (resultTypes) return ok(resultType(resultTypes.okType, valueType.unwrap()));
    return err({ type: "UNKNOWN_FUNCTION", name: "Err" });
  }

  function checkSomeLiteral(
    node: Extract<Node, { type: "SOME_LITERAL" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const valueType = checkExpression(node.value, locals, currentFunction);
    if (valueType.isErr()) return valueType;

    return ok(optionType(valueType.unwrap()));
  }

  function checkStaticCallExpression(
    node: Extract<Node, { type: "STATIC_CALL_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const enumVariants = enums.get(node.namespace);
    const enumVariant = enumVariants?.find((variant) => variant.name === node.member);
    if (enumVariants && enumVariant) {
      const checked = checkEnumVariantArgs(node.namespace, enumVariant, node.args, locals, currentFunction);
      if (checked.isErr()) return checked;

      node.nativeName = "__enum";
      return ok({ type: "NAMED_TYPE", name: node.namespace });
    }
    const signature = methods.get(methodKey(node.namespace, node.member, true));
    if (!signature) {
      if (enumVariants)
        return err({ type: "UNKNOWN_ENUM_VARIANT", enumName: node.namespace, variantName: node.member });
      return err({ type: "UNKNOWN_STATIC_MEMBER", namespace: node.namespace, memberName: node.member });
    }

    const checkedArgs = checkArguments(signature, node.args, locals, currentFunction);
    if (checkedArgs.isErr()) return checkedArgs;

    node.nativeName = methodNativeName(node.namespace, node.member, true);
    if (signature.errorType) return ok(resultType(signature.returnType, signature.errorType));
    if (signature.optionType) return ok(optionType(signature.returnType));
    return ok(signature.returnType);
  }

  function checkEnumVariantExpression(
    node: Extract<Node, { type: "ENUM_VARIANT_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const variants = enums.get(node.enumName);
    const variant = variants?.find((item) => item.name === node.variant);
    if (!variants || !variant)
      return err({ type: "UNKNOWN_ENUM_VARIANT", enumName: node.enumName, variantName: node.variant });

    const args = node.value ? [node.value] : [];
    const checked = checkEnumVariantArgs(node.enumName, variant, args, locals, currentFunction);
    if (checked.isErr()) return checked;

    return ok({ type: "NAMED_TYPE", name: node.enumName });
  }

  function checkEnumVariantArgs(
    enumName: string,
    variant: EnumVariant,
    args: Node[],
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<void, TypecheckerError> {
    const expectedCount = variant.payloadType ? 1 : 0;
    if (args.length !== expectedCount) {
      return err({
        type: "ARGUMENT_COUNT_MISMATCH",
        functionName: `${enumName}::${variant.name}`,
        expected: expectedCount,
        got: args.length,
      });
    }

    if (!variant.payloadType) return ok(undefined);

    const valueType = checkExpression(args[0] as Node, locals, currentFunction);
    if (valueType.isErr()) return valueType;

    if (isTypeAssignable(variant.payloadType, valueType.unwrap())) return ok(undefined);

    return err({
      type: "ARGUMENT_TYPE_MISMATCH",
      functionName: `${enumName}::${variant.name}`,
      parameterName: "value",
      expected: formatType(variant.payloadType),
      got: formatType(valueType.unwrap()),
    });
  }

  function checkMethodCallExpression(
    node: Extract<Node, { type: "METHOD_CALL_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const receiverType = checkExpression(node.receiver, locals, currentFunction);
    if (receiverType.isErr()) return receiverType;

    const receiver = receiverType.unwrap();
    if (receiver.type === "NAMED_TYPE") {
      const signature = methods.get(methodKey(receiver.name, node.method, false));
      if (signature) {
        const checkedArgs = checkArguments(
          { ...signature, params: signature.params.slice(1) },
          node.args,
          locals,
          currentFunction,
        );
        if (checkedArgs.isErr()) return checkedArgs;

        node.nativeName = methodNativeName(receiver.name, node.method, false);
        if (signature.errorType) return ok(resultType(signature.returnType, signature.errorType));
        if (signature.optionType) return ok(optionType(signature.returnType));
        return ok(signature.returnType);
      }
    }

    const method = getStdlibMethod(receiverType.unwrap(), node.method);
    if (!method) {
      return err({
        type: "UNKNOWN_METHOD",
        receiverType: formatType(receiverType.unwrap()),
        methodName: node.method,
      });
    }

    const genericMethod = resolveGenericMethod(receiverType.unwrap(), node.method);
    if (genericMethod) {
      if (node.args.length !== genericMethod.params.length) {
        return err({
          type: "ARGUMENT_COUNT_MISMATCH",
          functionName: method.qualifiedName,
          expected: genericMethod.params.length,
          got: node.args.length,
        });
      }

      for (const [index, arg] of node.args.entries()) {
        const argType = checkExpression(arg, locals, currentFunction);
        if (argType.isErr()) return argType;

        const expected = genericMethod.params[index] as TypeReference;
        if (!isTypeAssignable(expected, argType.unwrap())) {
          return err({
            type: "ARGUMENT_TYPE_MISMATCH",
            functionName: method.qualifiedName,
            parameterName: `arg${index + 1}`,
            expected: formatType(expected),
            got: formatType(argType.unwrap()),
          });
        }
      }

      node.nativeName = method.nativeName;
      return ok(genericMethod.returnType);
    }

    if (method.params.length !== node.args.length) {
      return err({
        type: "ARGUMENT_COUNT_MISMATCH",
        functionName: method.qualifiedName,
        expected: method.params.length,
        got: node.args.length,
      });
    }

    for (const [index, arg] of node.args.entries()) {
      const argType = checkExpression(arg, locals, currentFunction);
      if (argType.isErr()) return argType;

      const param = method.params[index];
      if (!param) {
        return err({
          type: "ARGUMENT_COUNT_MISMATCH",
          functionName: method.qualifiedName,
          expected: method.params.length,
          got: node.args.length,
        });
      }

      const assignable = isParamAssignable(param, argType.unwrap());
      if (assignable.isErr()) return assignable;

      if (!assignable.unwrap()) {
        return err({
          type: "ARGUMENT_TYPE_MISMATCH",
          functionName: method.qualifiedName,
          parameterName: param.name,
          expected: formatParamType(param),
          got: formatType(argType.unwrap()),
        });
      }
    }

    node.nativeName = method.nativeName;
    return ok(method.returnType);
  }

  function resolveGenericMethod(
    receiverType: TypeReference,
    methodName: string,
  ): { returnType: TypeReference; params: TypeReference[] } | undefined {
    if (receiverType.type !== "GENERIC_TYPE") return undefined;

    if (receiverType.name === "Option" && receiverType.args.length === 1) {
      const innerType = receiverType.args[0] as TypeReference;
      if (methodName === "unwrap") return { returnType: innerType, params: [] };
      if (methodName === "unwrap_or") return { returnType: innerType, params: [innerType] };
    }

    if (receiverType.name === "Result" && receiverType.args.length === 2) {
      const okType = receiverType.args[0] as TypeReference;
      if (methodName === "unwrap") return { returnType: okType, params: [] };
      if (methodName === "unwrap_or") return { returnType: okType, params: [okType] };
    }

    return undefined;
  }

  function checkFieldAccessExpression(
    node: Extract<Node, { type: "FIELD_ACCESS_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const receiverType = checkExpression(node.receiver, locals, currentFunction);
    if (receiverType.isErr()) return receiverType;

    const receiver = receiverType.unwrap();
    if (receiver.type !== "NAMED_TYPE") {
      return err({ type: "UNKNOWN_FIELD", structName: formatType(receiver), fieldName: node.field });
    }

    const fields = structs.get(receiver.name);
    if (!fields) return err({ type: "UNKNOWN_STRUCT", name: receiver.name });

    const field = fields.find((item) => item.name === node.field);
    if (!field) return err({ type: "UNKNOWN_FIELD", structName: receiver.name, fieldName: node.field });

    return ok(field.valueType);
  }

  function checkStructLiteral(
    node: Extract<Node, { type: "STRUCT_LITERAL" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const fields = structs.get(node.name);
    if (!fields) return err({ type: "UNKNOWN_STRUCT", name: node.name });

    const literalFields = new Map<string, Node>();
    for (const field of node.fields) {
      if (literalFields.has(field.name)) {
        return err({ type: "DUPLICATE_STRUCT_LITERAL_FIELD", structName: node.name, fieldName: field.name });
      }

      literalFields.set(field.name, field.value);
    }

    for (const field of fields) {
      const value = literalFields.get(field.name);
      if (!value) return err({ type: "MISSING_STRUCT_LITERAL_FIELD", structName: node.name, fieldName: field.name });

      const valueType = checkExpression(value, locals, currentFunction);
      if (valueType.isErr()) return valueType;

      if (!isTypeAssignable(field.valueType, valueType.unwrap())) {
        return err({
          type: "STRUCT_LITERAL_FIELD_TYPE_MISMATCH",
          structName: node.name,
          fieldName: field.name,
          expected: formatType(field.valueType),
          got: formatType(valueType.unwrap()),
        });
      }
    }

    for (const field of literalFields.keys()) {
      if (!fields.some((item) => item.name === field)) {
        return err({ type: "EXTRA_STRUCT_LITERAL_FIELD", structName: node.name, fieldName: field });
      }
    }

    return ok({ type: "NAMED_TYPE", name: node.name });
  }

  function checkPropagateExpression(
    node: Extract<Node, { type: "PROPAGATE_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    if (!currentFunction?.errorType) return err({ type: "PROPAGATE_OUTSIDE_FALLIBLE_FUNCTION" });

    const valueType = checkExpression(node.value, locals, currentFunction);
    if (valueType.isErr()) return valueType;

    const result = valueType.unwrap();
    if (result.type !== "GENERIC_TYPE" || result.name !== "Result" || result.args.length !== 2) {
      return err({ type: "PROPAGATE_NON_RESULT", got: formatType(result) });
    }

    const okType = result.args[0] as TypeReference;
    const errorType = result.args[1] as TypeReference;

    if (!isTypeEqual(errorType, currentFunction.errorType)) {
      return err({
        type: "PROPAGATE_ERROR_TYPE_MISMATCH",
        expected: formatType(currentFunction.errorType),
        got: formatType(errorType),
      });
    }

    return ok(okType);
  }

  function checkMatchExpression(
    node: Extract<Node, { type: "MATCH_EXPRESSION" }>,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const valueType = checkExpression(node.value, locals, currentFunction);
    if (valueType.isErr()) return valueType;

    const matchedType = valueType.unwrap();
    if (matchedType.type === "GENERIC_TYPE" && matchedType.name === "Option" && matchedType.args.length === 1) {
      return checkOptionMatchExpression(node.arms, matchedType.args[0] as TypeReference, locals, currentFunction);
    }

    if (matchedType.type === "NAMED_TYPE" && enums.has(matchedType.name)) {
      return checkEnumMatchExpression(node.arms, matchedType.name, locals, currentFunction);
    }

    return err({ type: "MATCH_NON_OPTION", got: formatType(matchedType) });
  }

  function checkOptionMatchStatement(
    arms: Extract<Node, { type: "MATCH_STATEMENT" }>["arms"],
    innerType: TypeReference,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<void, TypecheckerError> {
    let hasNoneArm = false;
    let hasBindingArm = false;

    for (const arm of arms) {
      const armLocals = new Map(locals);

      if (arm.pattern.type === "NONE_PATTERN") {
        if (hasNoneArm) return err({ type: "DUPLICATE_MATCH_ARM", pattern: "None" });
        hasNoneArm = true;
      } else if (arm.pattern.type === "BINDING_PATTERN") {
        if (hasBindingArm) return err({ type: "DUPLICATE_MATCH_ARM", pattern: "binding" });
        hasBindingArm = true;
        armLocals.set(arm.pattern.name, innerType);
      } else {
        return err({ type: "MATCH_NON_OPTION", got: arm.pattern.variant });
      }

      for (const statement of arm.body) {
        const checked = checkStatement(statement, currentFunction, armLocals);
        if (checked.isErr()) return checked;
      }
    }

    if (!hasNoneArm) return err({ type: "MISSING_MATCH_ARM", pattern: "None" });
    if (!hasBindingArm) return err({ type: "MISSING_MATCH_ARM", pattern: "binding" });

    return ok(undefined);
  }

  function checkOptionMatchExpression(
    arms: Extract<Node, { type: "MATCH_EXPRESSION" }>["arms"],
    innerType: TypeReference,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    let hasNoneArm = false;
    let hasBindingArm = false;
    let resultType: TypeReference | undefined;

    for (const arm of arms) {
      const armLocals = new Map(locals);

      if (arm.pattern.type === "NONE_PATTERN") {
        if (hasNoneArm) return err({ type: "DUPLICATE_MATCH_ARM", pattern: "None" });
        hasNoneArm = true;
      } else if (arm.pattern.type === "BINDING_PATTERN") {
        if (hasBindingArm) return err({ type: "DUPLICATE_MATCH_ARM", pattern: "binding" });
        hasBindingArm = true;
        armLocals.set(arm.pattern.name, innerType);
      } else {
        return err({ type: "MATCH_NON_OPTION", got: arm.pattern.variant });
      }

      const armType = checkExpression(arm.value, armLocals, currentFunction);
      if (armType.isErr()) return armType;

      if (!resultType) {
        resultType = armType.unwrap();
        continue;
      }

      if (!isTypeEqual(resultType, armType.unwrap())) {
        return err({
          type: "RETURN_TYPE_MISMATCH",
          functionName: "match",
          expected: formatType(resultType),
          got: formatType(armType.unwrap()),
        });
      }
    }

    if (!hasNoneArm) return err({ type: "MISSING_MATCH_ARM", pattern: "None" });
    if (!hasBindingArm) return err({ type: "MISSING_MATCH_ARM", pattern: "binding" });
    if (!resultType) return err({ type: "MISSING_MATCH_ARM", pattern: "binding" });

    return ok(resultType);
  }

  function checkEnumMatchStatement(
    arms: Extract<Node, { type: "MATCH_STATEMENT" }>["arms"],
    enumName: string,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<void, TypecheckerError> {
    const variants = enums.get(enumName) ?? [];
    const seen = new Set<string>();

    for (const arm of arms) {
      if (arm.pattern.type !== "ENUM_VARIANT_PATTERN") return err({ type: "MATCH_NON_ENUM", got: enumName });

      const pattern = arm.pattern;
      const variant = variants.find((item) => item.name === pattern.variant);
      if (!variant) return err({ type: "UNKNOWN_ENUM_VARIANT", enumName, variantName: pattern.variant });
      if (seen.has(variant.name)) return err({ type: "DUPLICATE_MATCH_ARM", pattern: variant.name });
      seen.add(variant.name);

      const armLocals = new Map(locals);
      const payload = validateEnumPattern(enumName, variant, pattern.binding);
      if (payload.isErr()) return payload;
      if (variant.payloadType && pattern.binding) armLocals.set(pattern.binding, variant.payloadType);

      for (const statement of arm.body) {
        const checked = checkStatement(statement, currentFunction, armLocals);
        if (checked.isErr()) return checked;
      }
    }

    for (const variant of variants) {
      if (!seen.has(variant.name)) return err({ type: "MISSING_MATCH_ARM", pattern: variant.name });
    }

    return ok(undefined);
  }

  function checkEnumMatchExpression(
    arms: Extract<Node, { type: "MATCH_EXPRESSION" }>["arms"],
    enumName: string,
    locals: Map<string, TypeReference>,
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const variants = enums.get(enumName) ?? [];
    const seen = new Set<string>();
    let resultType: TypeReference | undefined;

    for (const arm of arms) {
      if (arm.pattern.type !== "ENUM_VARIANT_PATTERN") return err({ type: "MATCH_NON_ENUM", got: enumName });

      const pattern = arm.pattern;
      const variant = variants.find((item) => item.name === pattern.variant);
      if (!variant) return err({ type: "UNKNOWN_ENUM_VARIANT", enumName, variantName: pattern.variant });
      if (seen.has(variant.name)) return err({ type: "DUPLICATE_MATCH_ARM", pattern: variant.name });
      seen.add(variant.name);

      const armLocals = new Map(locals);
      const payload = validateEnumPattern(enumName, variant, pattern.binding);
      if (payload.isErr()) return payload;
      if (variant.payloadType && pattern.binding) armLocals.set(pattern.binding, variant.payloadType);

      const armType = checkExpression(arm.value, armLocals, currentFunction);
      if (armType.isErr()) return armType;

      if (!resultType) {
        resultType = armType.unwrap();
        continue;
      }

      if (!isTypeEqual(resultType, armType.unwrap())) {
        return err({
          type: "RETURN_TYPE_MISMATCH",
          functionName: "match",
          expected: formatType(resultType),
          got: formatType(armType.unwrap()),
        });
      }
    }

    for (const variant of variants) {
      if (!seen.has(variant.name)) return err({ type: "MISSING_MATCH_ARM", pattern: variant.name });
    }

    if (!resultType) return err({ type: "MISSING_MATCH_ARM", pattern: enumName });
    return ok(resultType);
  }

  function validateEnumPattern(
    enumName: string,
    variant: EnumVariant,
    binding: string | undefined,
  ): Result<void, TypecheckerError> {
    if (variant.payloadType && !binding) {
      return err({ type: "ARGUMENT_COUNT_MISMATCH", functionName: `${enumName}.${variant.name}`, expected: 1, got: 0 });
    }

    if (!variant.payloadType && binding) {
      return err({ type: "ARGUMENT_COUNT_MISMATCH", functionName: `${enumName}.${variant.name}`, expected: 0, got: 1 });
    }

    return ok(undefined);
  }

  function isParamAssignable(
    param: FunctionSignature["params"][number],
    actual: TypeReference,
  ): Result<boolean, TypecheckerError> {
    if (param.trait) return ok(doesTypeImplementTrait(actual, param.trait, traitImplementations));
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
    currentFunction: FunctionSignature | null,
  ): Result<TypeReference, TypecheckerError> {
    const left = checkExpression(node.left, locals, currentFunction);
    if (left.isErr()) return left;

    const right = checkExpression(node.right, locals, currentFunction);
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

  function checkResultReturn(
    currentFunction: FunctionSignature,
    okType: TypeReference,
    errorType: TypeReference,
    value: Node,
    locals: Map<string, TypeReference>,
  ): Result<void, TypecheckerError> {
    if (value.type !== "OK_LITERAL" && value.type !== "ERR_LITERAL") {
      const actualType = checkExpression(value, locals, currentFunction);
      return err({
        type: "EXPECTED_RESULT_RETURN",
        functionName: currentFunction.name,
        expected: formatSignatureReturn(currentFunction),
        got: actualType.isOk() ? formatType(actualType.unwrap()) : value.type,
      });
    }

    const innerType = checkExpression(value.value, locals, currentFunction);
    if (innerType.isErr()) return innerType;

    const expected = value.type === "OK_LITERAL" ? okType : errorType;
    if (isTypeAssignable(expected, innerType.unwrap())) return ok(undefined);

    return err({
      type: "RETURN_TYPE_MISMATCH",
      functionName: currentFunction.name,
      expected: formatSignatureReturn(currentFunction),
      got: formatType(innerType.unwrap()),
    });
  }

  function checkOptionReturn(
    currentFunction: FunctionSignature,
    optionInnerType: TypeReference,
    value: Node,
    locals: Map<string, TypeReference>,
  ): Result<void, TypecheckerError> {
    if (value.type !== "SOME_LITERAL" && value.type !== "NONE_LITERAL") {
      const actualType = checkExpression(value, locals, currentFunction);
      return err({
        type: "EXPECTED_OPTION_RETURN",
        functionName: currentFunction.name,
        expected: formatSignatureReturn(currentFunction),
        got: actualType.isOk() ? formatType(actualType.unwrap()) : value.type,
      });
    }

    if (value.type === "NONE_LITERAL") return ok(undefined);

    const innerType = checkExpression(value.value, locals, currentFunction);
    if (innerType.isErr()) return innerType;
    if (isTypeAssignable(optionInnerType, innerType.unwrap())) return ok(undefined);

    return err({
      type: "RETURN_TYPE_MISMATCH",
      functionName: currentFunction.name,
      expected: formatSignatureReturn(currentFunction),
      got: formatType(innerType.unwrap()),
    });
  }

  function getFunctionOptionInnerType(signature: FunctionSignature): TypeReference | undefined {
    if (signature.optionType) return signature.returnType;
    if (signature.returnType.type === "GENERIC_TYPE" && signature.returnType.name === "Option") {
      return signature.returnType.args[0];
    }

    return undefined;
  }

  function getFunctionResultTypes(
    signature: FunctionSignature,
  ): { okType: TypeReference; errorType: TypeReference } | undefined {
    if (signature.errorType) return { okType: signature.returnType, errorType: signature.errorType };
    if (signature.returnType.type === "GENERIC_TYPE" && signature.returnType.name === "Result") {
      return {
        okType: signature.returnType.args[0] as TypeReference,
        errorType: signature.returnType.args[1] as TypeReference,
      };
    }

    return undefined;
  }

  function formatSignatureReturn(signature: FunctionSignature): string {
    if (signature.optionType) return `${formatType(signature.returnType)} ?`;
    if (!signature.errorType) return formatType(signature.returnType);

    return `${formatType(signature.returnType)} ? ${formatType(signature.errorType)}`;
  }

  function hasReturnStatement(body: Node[]): boolean {
    return body.some((statement) => statement.type === "RETURN_STATEMENT");
  }

  if (ast.type !== "PROGRAM") return err({ type: "EXPECTED_PROGRAM", got: ast.type });

  const collectedStructs = collectStructs(ast.body);
  if (collectedStructs.isErr()) return collectedStructs;

  const collectedEnums = collectEnums(ast.body);
  if (collectedEnums.isErr()) return collectedEnums;

  const checkedStructs = validateStructFields();
  if (checkedStructs.isErr()) return checkedStructs;

  const checkedEnums = validateEnumVariants();
  if (checkedEnums.isErr()) return checkedEnums;

  const impls = collectTraitImplementations(ast.body);
  if (impls.isErr()) return impls;

  const signatures = collectFunctionSignatures(ast.body);
  if (signatures.isErr()) return signatures;

  const implMethods = collectImplMethods(ast.body);
  if (implMethods.isErr()) return implMethods;

  const main = validateMainFunction();
  if (main.isErr()) return main;

  for (const statement of ast.body) {
    const checked = checkStatement(statement, null, new Map());
    if (checked.isErr()) return checked;
  }

  return ok(ast);
}

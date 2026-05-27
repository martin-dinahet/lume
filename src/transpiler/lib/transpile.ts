import { err, ok, type Result } from "@punpun-dev/ts-result";
import { formatType, type ImplMethod, type Node } from "../../ast";
import {
  DISPLAY_RUNTIME_SOURCE,
  OPTION_RUNTIME_SOURCE,
  RESULT_RUNTIME_SOURCE,
  STDLIB_FUNCTIONS,
  STDLIB_METHODS,
  getStdlibFunction,
  getStdlibMethodByName,
} from "../../stdlib";
import type { TranspilerError } from "../types/transpiler-error";

type TranspiledExpression = {
  code: string;
  before: string[];
};

export function transpile(ast: Node): Result<string, TranspilerError> {
  let temporaryIndex = 0;

  function indent(depth: number): string {
    return "  ".repeat(depth);
  }

  function nextTemporary(): string {
    temporaryIndex += 1;
    return `__ls_try_${temporaryIndex}`;
  }

  function methodNativeName(typeName: string, methodName: string, isStatic: boolean): string {
    return `__ls_${isStatic ? "static" : "method"}_${sanitizeIdentifier(typeName)}_${methodName}`;
  }

  function sanitizeIdentifier(value: string): string {
    return value.replace(/[^a-zA-Z0-9_]/g, "_");
  }

  function transpileFunction(
    name: string,
    params: string[],
    statements: Node[],
    depth: number,
  ): Result<string, TranspilerError> {
    const body: string[] = [];

    for (const statement of statements) {
      const generated = transpileNode(statement, depth + 1);
      if (generated.isOk()) {
        body.push(generated.value);
      } else {
        return generated;
      }
    }

    return ok(`function ${name}(${params.join(", ")}) {\n${body.join("\n")}\n${indent(depth)}}`);
  }

  function transpileImplMethod(typeName: string, method: ImplMethod, depth: number): Result<string, TranspilerError> {
    return transpileFunction(
      methodNativeName(typeName, method.name, method.isStatic),
      method.params.map((param) => param.name),
      method.body,
      depth,
    );
  }

  function transpileEnumMatchStatement(
    node: Extract<Node, { type: "MATCH_STATEMENT" }>,
    depth: number,
  ): Result<string, TranspilerError> {
    const value = transpileExpression(node.value);
    if (value.isErr()) return err(value.error);

    const temporary = nextTemporary();
    const lines = [
      ...value.unwrap().before.map((line) => `${indent(depth)}${line}`),
      `${indent(depth)}const ${temporary} = ${value.unwrap().code};`,
    ];

    for (const [index, arm] of node.arms.entries()) {
      if (arm.pattern.type !== "ENUM_VARIANT_PATTERN") return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });

      const body: string[] = [];
      if (arm.pattern.binding) body.push(`${indent(depth + 1)}const ${arm.pattern.binding} = ${temporary}.value;`);
      for (const statement of arm.body) {
        const generated = transpileNode(statement, depth + 1);
        if (generated.isErr()) return generated;
        body.push(generated.unwrap());
      }

      lines.push(
        `${indent(depth)}${index === 0 ? "if" : "} else if"} (${temporary}.__variant === ${JSON.stringify(arm.pattern.variant)}) {`,
      );
      lines.push(body.join("\n"));
    }

    lines.push(`${indent(depth)}}`);
    return ok(lines.join("\n"));
  }

  function transpileEnumMatchExpression(
    node: Extract<Node, { type: "MATCH_EXPRESSION" }>,
  ): Result<TranspiledExpression, TranspilerError> {
    const value = transpileExpression(node.value);
    if (value.isErr()) return value;

    const temporary = nextTemporary();
    const lines = ["(() => {", `  const ${temporary} = ${value.unwrap().code};`];

    for (const [index, arm] of node.arms.entries()) {
      if (arm.pattern.type !== "ENUM_VARIANT_PATTERN") return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });

      const armValue = transpileExpression(arm.value);
      if (armValue.isErr()) return armValue;

      lines.push(
        `  ${index === 0 ? "if" : "} else if"} (${temporary}.__variant === ${JSON.stringify(arm.pattern.variant)}) {`,
      );
      if (arm.pattern.binding) lines.push(`    const ${arm.pattern.binding} = ${temporary}.value;`);
      lines.push(...armValue.unwrap().before.map((line) => `    ${line}`));
      lines.push(`    return ${armValue.unwrap().code};`);
    }

    lines.push("  }", "})()");
    return ok({ code: lines.join("\n"), before: value.unwrap().before });
  }

  function transpileNode(node: Node, depth: number): Result<string, TranspilerError> {
    switch (node.type) {
      case "PROGRAM": {
        const body = [
          RESULT_RUNTIME_SOURCE,
          OPTION_RUNTIME_SOURCE,
          DISPLAY_RUNTIME_SOURCE,
          ...STDLIB_FUNCTIONS.map((fn) => fn.runtimeSource),
          ...STDLIB_METHODS.map((method) => method.runtimeSource),
        ];

        for (const statement of node.body) {
          const generated = transpileNode(statement, depth);
          if (generated.isOk()) {
            if (generated.value.length > 0) body.push(generated.value);
          } else {
            return generated;
          }
        }

        body.push("main();");

        return ok(body.join("\n\n"));
      }

      case "FN_DECLARATION": {
        return transpileFunction(
          node.name,
          node.params.map((param) => param.name),
          node.body,
          depth,
        );
      }

      case "STRUCT_DECLARATION":
      case "ENUM_DECLARATION":
      case "IMPL_DECLARATION":
        return ok("");

      case "IMPL_BLOCK": {
        const body: string[] = [];
        const typeName = formatType(node.targetType);
        for (const method of node.methods) {
          const generated = transpileImplMethod(typeName, method, depth);
          if (generated.isErr()) return generated;

          body.push(generated.unwrap());
        }

        return ok(body.join("\n\n"));
      }

      case "RETURN_STATEMENT": {
        const value = transpileExpression(node.value);
        if (value.isErr()) return err(value.error);

        const generated = value.unwrap();
        const before = generated.before.map((line) => `${indent(depth)}${line}`);
        const expression = generated.code;

        return ok([...before, `${indent(depth)}return ${expression};`].join("\n"));
      }

      case "VARIABLE_DECLARATION": {
        const value = transpileExpression(node.value);
        if (value.isErr()) return err(value.error);

        const generated = value.unwrap();
        return ok(
          [
            ...generated.before.map((line) => `${indent(depth)}${line}`),
            `${indent(depth)}${node.kind} ${node.name} = ${generated.code};`,
          ].join("\n"),
        );
      }

      case "IF_STATEMENT": {
        const condition = transpileExpression(node.condition);
        if (condition.isErr()) return err(condition.error);

        const thenBody: string[] = [];
        for (const statement of node.thenBody) {
          const generated = transpileNode(statement, depth + 1);
          if (generated.isErr()) return generated;
          thenBody.push(generated.unwrap());
        }

        const before = condition.unwrap().before.map((line) => `${indent(depth)}${line}`);
        const lines = [
          ...before,
          `${indent(depth)}if (${condition.unwrap().code}) {`,
          thenBody.join("\n"),
          `${indent(depth)}}`,
        ];

        if (node.elseBody) {
          const elseBody: string[] = [];
          for (const statement of node.elseBody) {
            const generated = transpileNode(statement, depth + 1);
            if (generated.isErr()) return generated;
            elseBody.push(generated.unwrap());
          }

          lines[lines.length - 1] = `${indent(depth)}} else {`;
          lines.push(elseBody.join("\n"), `${indent(depth)}}`);
        }

        return ok(lines.join("\n"));
      }

      case "MATCH_STATEMENT": {
        if (node.arms.some((arm) => arm.pattern.type === "ENUM_VARIANT_PATTERN")) {
          return transpileEnumMatchStatement(node, depth);
        }

        const value = transpileExpression(node.value);
        if (value.isErr()) return err(value.error);

        const temporary = nextTemporary();
        const noneArm = node.arms.find((arm) => arm.pattern.type === "NONE_PATTERN");
        const bindingArm = node.arms.find((arm) => arm.pattern.type === "BINDING_PATTERN");
        if (!noneArm || !bindingArm || bindingArm.pattern.type !== "BINDING_PATTERN") {
          return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });
        }

        const noneBody: string[] = [];
        for (const statement of noneArm.body) {
          const generated = transpileNode(statement, depth + 1);
          if (generated.isErr()) return generated;
          noneBody.push(generated.unwrap());
        }

        const bindingBody: string[] = [`${indent(depth + 1)}const ${bindingArm.pattern.name} = ${temporary}.unwrap();`];
        for (const statement of bindingArm.body) {
          const generated = transpileNode(statement, depth + 1);
          if (generated.isErr()) return generated;
          bindingBody.push(generated.unwrap());
        }

        return ok(
          [
            ...value.unwrap().before.map((line) => `${indent(depth)}${line}`),
            `${indent(depth)}const ${temporary} = ${value.unwrap().code};`,
            `${indent(depth)}if (${temporary}.is_none()) {`,
            noneBody.join("\n"),
            `${indent(depth)}} else {`,
            bindingBody.join("\n"),
            `${indent(depth)}}`,
          ].join("\n"),
        );
      }

      case "EXPRESSION_STATEMENT": {
        const value = transpileExpression(node.value);
        if (value.isErr()) return err(value.error);

        const generated = value.unwrap();
        return ok(
          [...generated.before.map((line) => `${indent(depth)}${line}`), `${indent(depth)}${generated.code};`].join(
            "\n",
          ),
        );
      }

      default: {
        const expression = transpileExpression(node);
        if (expression.isErr()) return err(expression.error);

        const generated = expression.unwrap();
        return ok([...generated.before.map((line) => `${indent(depth)}${line}`), generated.code].join("\n"));
      }
    }
  }

  function transpileExpression(node: Node): Result<TranspiledExpression, TranspilerError> {
    switch (node.type) {
      case "CALL_EXPRESSION": {
        const callee = getStdlibFunction(node.callee)?.nativeName ?? node.callee;
        const args: string[] = [];
        const before: string[] = [];

        for (const arg of node.args) {
          const generated = transpileExpression(arg);
          if (generated.isOk()) {
            before.push(...generated.value.before);
            args.push(generated.value.code);
          } else {
            return generated;
          }
        }

        return ok({ code: `${callee}(${args.join(", ")})`, before });
      }

      case "STATIC_CALL_EXPRESSION": {
        const args: string[] = [];
        const before: string[] = [];
        for (const arg of node.args) {
          const generated = transpileExpression(arg);
          if (!generated.isOk()) return generated;

          before.push(...generated.value.before);
          args.push(generated.value.code);
        }

        if (node.nativeName === "__enum") {
          const fields = [`__type: ${JSON.stringify(node.namespace)}`, `__variant: ${JSON.stringify(node.member)}`];
          if (args.length === 1) fields.push(`value: ${args[0]}`);

          return ok({ code: `{ ${fields.join(", ")} }`, before });
        }

        const callee = node.nativeName ?? methodNativeName(node.namespace, node.member, true);
        return ok({ code: `${callee}(${args.join(", ")})`, before });
      }

      case "ENUM_VARIANT_EXPRESSION": {
        const before: string[] = [];
        const fields = [`__type: ${JSON.stringify(node.enumName)}`, `__variant: ${JSON.stringify(node.variant)}`];
        if (node.value) {
          const value = transpileExpression(node.value);
          if (!value.isOk()) return value;

          before.push(...value.value.before);
          fields.push(`value: ${value.value.code}`);
        }

        return ok({ code: `{ ${fields.join(", ")} }`, before });
      }

      case "METHOD_CALL_EXPRESSION": {
        const method = node.nativeName ? { nativeName: node.nativeName } : getStdlibMethodByName(node.method);
        if (!method) return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });

        const receiver = transpileExpression(node.receiver);
        if (!receiver.isOk()) return receiver;

        const before = [...receiver.value.before];
        const args: string[] = [receiver.value.code];
        for (const arg of node.args) {
          const generated = transpileExpression(arg);
          if (generated.isOk()) {
            before.push(...generated.value.before);
            args.push(generated.value.code);
          } else {
            return generated;
          }
        }

        return ok({ code: `${method.nativeName}(${args.join(", ")})`, before });
      }

      case "FIELD_ACCESS_EXPRESSION": {
        const receiver = transpileExpression(node.receiver);
        if (!receiver.isOk()) return receiver;

        return ok({ code: `${receiver.value.code}.${node.field}`, before: receiver.value.before });
      }

      case "STRUCT_LITERAL": {
        const fields: string[] = [`__type: ${JSON.stringify(node.name)}`];
        const before: string[] = [];

        for (const field of node.fields) {
          const generated = transpileExpression(field.value);
          if (!generated.isOk()) return generated;

          before.push(...generated.value.before);
          fields.push(`${field.name}: ${generated.value.code}`);
        }

        return ok({ code: `{ ${fields.join(", ")} }`, before });
      }

      case "MATCH_EXPRESSION": {
        if (node.arms.some((arm) => arm.pattern.type === "ENUM_VARIANT_PATTERN")) {
          return transpileEnumMatchExpression(node);
        }

        const value = transpileExpression(node.value);
        if (value.isErr()) return value;

        const temporary = nextTemporary();
        const noneArm = node.arms.find((arm) => arm.pattern.type === "NONE_PATTERN");
        const bindingArm = node.arms.find((arm) => arm.pattern.type === "BINDING_PATTERN");
        if (!noneArm || !bindingArm || bindingArm.pattern.type !== "BINDING_PATTERN") {
          return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });
        }

        const noneValue = transpileExpression(noneArm.value);
        if (noneValue.isErr()) return noneValue;

        const bindingValue = transpileExpression(bindingArm.value);
        if (bindingValue.isErr()) return bindingValue;

        const code = [
          "(() => {",
          `  const ${temporary} = ${value.unwrap().code};`,
          `  if (${temporary}.is_none()) {`,
          ...noneValue.unwrap().before.map((line) => `    ${line}`),
          `    return ${noneValue.unwrap().code};`,
          "  }",
          `  const ${bindingArm.pattern.name} = ${temporary}.unwrap();`,
          ...bindingValue.unwrap().before.map((line) => `  ${line}`),
          `  return ${bindingValue.unwrap().code};`,
          "})()",
        ].join("\n");

        return ok({ code, before: value.unwrap().before });
      }

      case "PROPAGATE_EXPRESSION": {
        const value = transpileExpression(node.value);
        if (!value.isOk()) return value;

        const temporary = nextTemporary();
        return ok({
          code: `${temporary}.unwrap()`,
          before: [
            ...value.value.before,
            `const ${temporary} = ${value.value.code};`,
            `if (${temporary}.is_err()) return ${temporary};`,
          ],
        });
      }

      case "BINARY_EXPRESSION": {
        const left = transpileExpression(node.left);
        if (!left.isOk()) return left;

        const right = transpileExpression(node.right);
        if (!right.isOk()) return right;

        return ok({
          code: `(${left.value.code} ${node.operator} ${right.value.code})`,
          before: [...left.value.before, ...right.value.before],
        });
      }

      case "IDENTIFIER":
        return ok({ code: node.name, before: [] });

      case "OK_LITERAL": {
        const value = transpileExpression(node.value);
        if (!value.isOk()) return value;

        return ok({ code: `__ls_ok(${value.value.code})`, before: value.value.before });
      }

      case "ERR_LITERAL": {
        const value = transpileExpression(node.value);
        if (!value.isOk()) return value;

        return ok({ code: `__ls_err(${value.value.code})`, before: value.value.before });
      }

      case "SOME_LITERAL": {
        const value = transpileExpression(node.value);
        if (!value.isOk()) return value;

        return ok({ code: `__ls_some(${value.value.code})`, before: value.value.before });
      }

      case "NONE_LITERAL":
        return ok({ code: "__ls_none()", before: [] });

      case "NUMBER_LITERAL":
        return ok({ code: String(node.value), before: [] });

      case "STRING_LITERAL":
        return ok({ code: JSON.stringify(node.value), before: [] });

      default:
        return err({ type: "UNSUPPORTED_NODE", nodeType: node.type });
    }
  }

  return transpileNode(ast, 0);
}

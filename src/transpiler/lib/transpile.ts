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
  ScopedAccessExpressionNode,
  StringLiteralNode,
  StructLiteralExpressionNode,
  UnaryExpressionNode,
  VariableDeclarationNode,
} from "../../ast";
import type { TranspilerError } from "../types/transpiler-error";

export class Transpiler {
  private constructor() {}

  static transpile(ast: Node): Result<string, TranspilerError> {
    return new Transpiler().transpileNode(ast);
  }

  private transpileNode(node: Node, depth = 0): Result<string, TranspilerError> {
    switch (node.type) {
      case "PROGRAM":
        return this.transpileProgram(node, depth);

      case "TYPE_DECLARATION":
        return Result.success("");

      case "FUNCTION_DECLARATION":
        return this.transpileFunctionDeclaration(node, depth);

      case "BLOCK_STATEMENT":
        return this.transpileBlockStatement(node, depth);

      case "IF_STATEMENT":
        return this.transpileIfStatement(node, depth);

      case "VARIABLE_DECLARATION":
        return this.transpileVariableDeclaration(node, depth);

      case "ASSIGNMENT_STATEMENT":
        return this.transpileAssignmentStatement(node, depth);

      case "RETURN_STATEMENT":
        return this.transpileReturnStatement(node, depth);

      case "EXPRESSION_STATEMENT":
        return this.transpileExpressionStatement(node, depth);

      default:
        return Result.failure({ type: "UNSUPPORTED_NODE", nodeType: node.type });
    }
  }

  private transpileExpression(node: Node): Result<string, TranspilerError> {
    switch (node.type) {
      case "BINARY_EXPRESSION":
        return this.transpileBinaryExpression(node);

      case "UNARY_EXPRESSION":
        return this.transpileUnaryExpression(node);

      case "CALL_EXPRESSION":
        return this.transpileCallExpression(node);

      case "SCOPED_ACCESS_EXPRESSION":
        return this.transpileScopedAccessExpression(node);

      case "MEMBER_ACCESS_EXPRESSION":
        return this.transpileMemberAccessExpression(node);

      case "STRUCT_LITERAL_EXPRESSION":
        return this.transpileStructLiteralExpression(node);

      case "IDENTIFIER":
        return this.transpileIdentifier(node);

      case "NUMBER_LITERAL":
        return this.transpileNumberLiteral(node);

      case "STRING_LITERAL":
        return this.transpileStringLiteral(node);

      case "BOOLEAN_LITERAL":
        return this.transpileBooleanLiteral(node);

      default:
        return Result.failure({ type: "UNSUPPORTED_NODE", nodeType: node.type });
    }
  }

  private transpileProgram(node: ProgramNode, depth: number): Result<string, TranspilerError> {
    const body: string[] = [];
    for (const statement of node.body) {
      const generated = this.transpileNode(statement, depth);
      if (generated.isFailure()) return generated;

      const output = generated.unwrapOrThrow();
      if (output.length > 0) body.push(output);
    }

    return Result.success(body.join("\n"));
  }

  private transpileFunctionDeclaration(node: FunctionDeclarationNode, depth: number): Result<string, TranspilerError> {
    const params = node.parameters.map((parameter) => parameter.name).join(", ");
    const name = node.namespace ? `${node.namespace.name}$${node.name}` : node.name;
    const body = this.transpileBlock(node.body, depth);
    if (body.isFailure()) return body;

    const lines = body.unwrapOrThrow().split("\n");
    lines[0] = `${this.indent(depth)}function ${name}(${params}) {`;
    return Result.success(lines.join("\n"));
  }

  private transpileVariableDeclaration(node: VariableDeclarationNode, depth: number): Result<string, TranspilerError> {
    const value = this.transpileExpression(node.value);
    if (value.isFailure()) return value;

    return Result.success(`${this.indent(depth)}let ${node.name} = ${value.unwrapOrThrow()};`);
  }

  private transpileAssignmentStatement(node: AssignmentStatementNode, depth: number): Result<string, TranspilerError> {
    const target = this.transpileAssignmentTarget(node.target);
    if (target.isFailure()) return target;

    const value = this.transpileExpression(node.value);
    if (value.isFailure()) return value;

    return Result.success(`${this.indent(depth)}${target.unwrapOrThrow()} ${node.operator} ${value.unwrapOrThrow()};`);
  }

  private transpileAssignmentTarget(node: AssignmentTargetNode): Result<string, TranspilerError> {
    switch (node.type) {
      case "IDENTIFIER":
        return this.transpileIdentifier(node);

      case "MEMBER_ACCESS_EXPRESSION":
        return this.transpileMemberAccessExpression(node);
    }
  }

  private transpileBlockStatement(node: BlockStatementNode, depth: number): Result<string, TranspilerError> {
    return this.transpileBlock(node.body, depth);
  }

  private transpileIfStatement(node: IfStatementNode, depth: number): Result<string, TranspilerError> {
    const condition = this.transpileExpression(node.condition);
    if (condition.isFailure()) return condition;

    const body = this.transpileBlock(node.thenBody, depth);
    if (body.isFailure()) return body;

    const lines = body.unwrapOrThrow().split("\n");
    lines[0] = `${this.indent(depth)}if (${condition.unwrapOrThrow()}) {`;
    return Result.success(lines.join("\n"));
  }

  private transpileReturnStatement(
    node: Extract<Node, { type: "RETURN_STATEMENT" }>,
    depth: number,
  ): Result<string, TranspilerError> {
    if (!node.value) return Result.success(`${this.indent(depth)}return;`);

    const value = this.transpileExpression(node.value);
    if (value.isFailure()) return value;

    return Result.success(`${this.indent(depth)}return ${value.unwrapOrThrow()};`);
  }

  private transpileExpressionStatement(
    node: Extract<Node, { type: "EXPRESSION_STATEMENT" }>,
    depth: number,
  ): Result<string, TranspilerError> {
    const expression = this.transpileExpression(node.value);
    if (expression.isFailure()) return expression;

    return Result.success(`${this.indent(depth)}${expression.unwrapOrThrow()};`);
  }

  private transpileBinaryExpression(node: BinaryExpressionNode): Result<string, TranspilerError> {
    const left = this.transpileExpression(node.left);
    if (left.isFailure()) return left;

    const right = this.transpileExpression(node.right);
    if (right.isFailure()) return right;

    return Result.success(`(${left.unwrapOrThrow()} ${node.operator} ${right.unwrapOrThrow()})`);
  }

  private transpileUnaryExpression(node: UnaryExpressionNode): Result<string, TranspilerError> {
    const value = this.transpileExpression(node.value);
    if (value.isFailure()) return value;

    return Result.success(`(${node.operator}${value.unwrapOrThrow()})`);
  }

  private transpileCallExpression(node: CallExpressionNode): Result<string, TranspilerError> {
    if (node.resolution?.type === "METHOD" && node.callee.type === "MEMBER_ACCESS_EXPRESSION") {
      const receiver = this.transpileExpression(node.callee.object);
      if (receiver.isFailure()) return receiver;

      const args = this.transpileArguments(node.args);
      if (args.isFailure()) return args;

      const renderedArgs = args.unwrapOrThrow();
      const allArgs = [receiver.unwrapOrThrow(), ...renderedArgs].join(", ");
      return Result.success(`${node.resolution.emittedName}(${allArgs})`);
    }

    if (node.resolution) {
      const args = this.transpileArguments(node.args);
      if (args.isFailure()) return args;

      return Result.success(`${node.resolution.emittedName}(${args.unwrapOrThrow().join(", ")})`);
    }

    const callee = this.transpileExpression(node.callee);
    if (callee.isFailure()) return callee;

    const args = this.transpileArguments(node.args);
    if (args.isFailure()) return args;

    return Result.success(`${callee.unwrapOrThrow()}(${args.unwrapOrThrow().join(", ")})`);
  }

  private transpileArguments(args: Node[]): Result<string[], TranspilerError> {
    const rendered: string[] = [];
    for (const arg of args) {
      const value = this.transpileExpression(arg);
      if (value.isFailure()) return value;
      rendered.push(value.unwrapOrThrow());
    }
    return Result.success(rendered);
  }

  private transpileScopedAccessExpression(node: ScopedAccessExpressionNode): Result<string, TranspilerError> {
    const object = this.transpileExpression(node.object);
    if (object.isFailure()) return object;
    return Result.success(`${object.unwrapOrThrow()}$${node.member}`);
  }

  private transpileMemberAccessExpression(node: MemberAccessExpressionNode): Result<string, TranspilerError> {
    const object = this.transpileExpression(node.object);
    if (object.isFailure()) return object;
    return Result.success(`${object.unwrapOrThrow()}.${node.member}`);
  }

  private transpileStructLiteralExpression(node: StructLiteralExpressionNode): Result<string, TranspilerError> {
    const fields: string[] = [];
    for (const field of node.fields) {
      const value = this.transpileExpression(field.value);
      if (value.isFailure()) return value;
      fields.push(`${field.name}: ${value.unwrapOrThrow()}`);
    }
    return Result.success(`({ ${fields.join(", ")} })`);
  }

  private transpileIdentifier(node: IdentifierNode): Result<string, TranspilerError> {
    return Result.success(node.name);
  }

  private transpileNumberLiteral(node: NumberLiteralNode): Result<string, TranspilerError> {
    return Result.success(String(node.value));
  }

  private transpileStringLiteral(node: StringLiteralNode): Result<string, TranspilerError> {
    return Result.success(JSON.stringify(node.value));
  }

  private transpileBooleanLiteral(node: BooleanLiteralNode): Result<string, TranspilerError> {
    return Result.success(String(node.value));
  }

  private transpileBlock(body: Node[], depth: number): Result<string, TranspilerError> {
    const lines = [`${this.indent(depth)}{`];

    for (const statement of body) {
      const generated = this.transpileNode(statement, depth + 1);
      if (generated.isFailure()) return generated;

      const output = generated.unwrapOrThrow();
      if (output.length > 0) lines.push(output);
    }

    lines.push(`${this.indent(depth)}}`);
    return Result.success(lines.join("\n"));
  }

  private indent(depth: number): string {
    return "  ".repeat(depth);
  }
}

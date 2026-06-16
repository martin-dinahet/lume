import { Option } from "@punpun-dev/ts-option";
import { Result } from "@punpun-dev/ts-result";
import type {
  AssignmentOperator,
  AssignmentStatementNode,
  AssignmentTargetNode,
  BinaryExpressionNode,
  BlockStatementNode,
  BooleanLiteralNode,
  CallExpressionNode,
  ExpressionStatementNode,
  FunctionDeclarationNode,
  FunctionParameterNode,
  IdentifierNode,
  IfStatementNode,
  Node,
  NumberLiteralNode,
  ProgramNode,
  ReturnStatementNode,
  ReturnType,
  ScopedAccessExpressionNode,
  StringLiteralNode,
  StructLiteralExpressionNode,
  StructLiteralFieldNode,
  TypeAnnotation,
  TypeDeclarationNode,
  TypeFieldNode,
  UnaryExpressionNode,
  VariableDeclarationNode,
} from "../../ast";
import type { Token, TokenType } from "../../tokenizer";
import { BINARY_OPERATORS } from "../constants/binary-operators";
import { PRECEDENCE } from "../constants/precedence";
import type { ParserError } from "../types/parser-error";

const ASSIGNMENT_OPERATORS = new Map<TokenType, AssignmentOperator>([
  ["ASSIGN_SYMBOL", "="],
  ["ADD_ASSIGN_SYMBOL", "+="],
  ["SUB_ASSIGN_SYMBOL", "-="],
  ["MUL_ASSIGN_SYMBOL", "*="],
  ["DIV_ASSIGN_SYMBOL", "/="],
  ["MOD_ASSIGN_SYMBOL", "%="],
  ["POW_ASSIGN_SYMBOL", "**="],
]);

export class Parser {
  private position = 0;
  private allowStructLiteral = true;

  private constructor(
    private readonly tokens: Token[],
    private readonly sourceLength: number,
  ) {}

  static parse(tokens: Token[], sourceLength = 0): Result<Node, ParserError> {
    return new Parser(tokens, sourceLength).parseProgram();
  }

  private current(): Option<Token> {
    return Option.fromNullable(this.tokens[this.position]);
  }

  private isAtEnd(): boolean {
    return this.position >= this.tokens.length;
  }

  private advance(): Token {
    const token = this.current();
    if (token.isNone()) throw new Error("Cannot advance past the end of the token stream.");

    this.position += 1;
    return this.unwrapOption(token, "Cannot advance past the end of the token stream.");
  }

  private previous(): Token {
    const token = Option.fromNullable(this.tokens[this.position - 1]);
    if (token.isNone()) throw new Error("Cannot read a previous token before parsing starts.");

    return this.unwrapOption(token, "Cannot read a previous token before parsing starts.");
  }

  private eofPosition(): number {
    const token = Option.fromNullable(this.tokens[this.position - 1]);
    if (token.isNone()) return this.sourceLength;

    const previous = this.unwrapOption(token, "Cannot read a previous token before parsing starts.");
    return previous.position + previous.value.length;
  }

  private check(type: TokenType): boolean {
    const token = this.current();
    return token.isSome() && this.unwrapOption(token, "Cannot check an empty token.").type === type;
  }

  private match(type: TokenType): boolean {
    if (!this.check(type)) return false;

    this.advance();
    return true;
  }

  private consume(type: TokenType): Result<Token, ParserError> {
    return this.consumeExpected(type, type);
  }

  private consumeExpected(type: TokenType, expected: string): Result<Token, ParserError> {
    if (this.check(type)) return Result.success(this.advance());

    const token = this.current();
    if (token.isNone()) return Result.failure({ type: "UNEXPECTED_EOF", expected, position: this.eofPosition() });

    const current = this.unwrapOption(token, "Cannot consume an empty token.");
    return Result.failure({
      type: "UNEXPECTED_TOKEN",
      expected,
      got: current.type,
      position: current.position,
      length: current.value.length,
    });
  }

  private parseProgram(): Result<ProgramNode, ParserError> {
    const body: Node[] = [];

    while (!this.isAtEnd()) {
      const statement = this.parseDeclarationOrStatement();
      if (statement.isFailure()) return statement;

      body.push(statement.unwrapOrThrow());
    }

    return Result.success({ type: "PROGRAM", body });
  }

  private parseDeclarationOrStatement(): Result<Node, ParserError> {
    if (this.check("TYPE_KEYWORD")) return this.parseTypeDeclaration();
    if (this.check("FN_KEYWORD")) return this.parseFunctionDeclaration();
    return this.parseStatement();
  }

  private parseStatement(): Result<Node, ParserError> {
    if (this.check("LET_KEYWORD")) return this.parseVariableDeclaration();
    if (this.check("LBRACE_SYMBOL")) return this.parseBlockStatement();
    if (this.check("IF_KEYWORD")) return this.parseIfStatement();
    if (this.check("RETURN_KEYWORD")) return this.parseReturnStatement();
    return this.parseExpressionStatement();
  }

  private parseTypeDeclaration(): Result<TypeDeclarationNode, ParserError> {
    const keyword = this.consume("TYPE_KEYWORD");
    if (keyword.isFailure()) return keyword;

    const name = this.consumeExpected("IDENTIFIER", "type name");
    if (name.isFailure()) return name;

    const leftBrace = this.consume("LBRACE_SYMBOL");
    if (leftBrace.isFailure()) return leftBrace;

    const fields: TypeFieldNode[] = [];
    while (!this.check("RBRACE_SYMBOL")) {
      if (this.isAtEnd()) {
        return Result.failure({ type: "UNEXPECTED_EOF", expected: "RBRACE_SYMBOL", position: this.eofPosition() });
      }

      const field = this.parseTypeField();
      if (field.isFailure()) return field;
      fields.push(field.unwrapOrThrow());

      if (!this.match("COMMA_SYMBOL")) break;
    }

    const rightBrace = this.consume("RBRACE_SYMBOL");
    if (rightBrace.isFailure()) return rightBrace;

    const nameToken = name.unwrapOrThrow();
    return Result.success({
      type: "TYPE_DECLARATION",
      name: nameToken.value,
      namePosition: nameToken.position,
      nameLength: nameToken.value.length,
      fields,
    });
  }

  private parseTypeField(): Result<TypeFieldNode, ParserError> {
    const name = this.consumeExpected("IDENTIFIER", "field name in type declaration");
    if (name.isFailure()) return name;

    const colon = this.consume("COLON_SYMBOL");
    if (colon.isFailure()) return colon;

    const annotation = this.parseTypeAnnotation("field type in type declaration");
    if (annotation.isFailure()) return annotation;

    const nameToken = name.unwrapOrThrow();
    return Result.success({
      type: "TYPE_FIELD",
      name: nameToken.value,
      namePosition: nameToken.position,
      nameLength: nameToken.value.length,
      annotation: annotation.unwrapOrThrow(),
    });
  }

  private parseFunctionDeclaration(): Result<FunctionDeclarationNode, ParserError> {
    const keyword = this.consume("FN_KEYWORD");
    if (keyword.isFailure()) return keyword;

    const firstName = this.consumeExpected("IDENTIFIER", "function name");
    if (firstName.isFailure()) return firstName;
    const firstNameToken = firstName.unwrapOrThrow();

    let namespace: IdentifierNode | undefined;
    let nameToken = firstNameToken;
    if (this.match("SCOPE_SYMBOL")) {
      namespace = {
        type: "IDENTIFIER",
        name: firstNameToken.value,
        position: firstNameToken.position,
        length: firstNameToken.value.length,
      };

      const scopedName = this.consumeExpected("IDENTIFIER", "scoped function name");
      if (scopedName.isFailure()) return scopedName;
      nameToken = scopedName.unwrapOrThrow();
    }

    const parameters = this.parseParameterList(namespace !== undefined);
    if (parameters.isFailure()) return parameters;

    const arrow = this.consume("ARROW_SYMBOL");
    if (arrow.isFailure()) return arrow;

    const returnType = this.parseReturnType();
    if (returnType.isFailure()) return returnType;

    const body = this.parseBlockBody();
    if (body.isFailure()) return body;

    return Result.success({
      type: "FUNCTION_DECLARATION",
      name: nameToken.value,
      namePosition: nameToken.position,
      nameLength: nameToken.value.length,
      ...(namespace ? { namespace } : {}),
      parameters: parameters.unwrapOrThrow(),
      returnType: returnType.unwrapOrThrow(),
      body: body.unwrapOrThrow(),
    });
  }

  private parseParameterList(allowImplicitSelf: boolean): Result<FunctionParameterNode[], ParserError> {
    const leftParen = this.consume("LPAREN_SYMBOL");
    if (leftParen.isFailure()) return leftParen;

    const parameters: FunctionParameterNode[] = [];
    if (this.match("RPAREN_SYMBOL")) return Result.success(parameters);

    while (true) {
      const parameter = this.parseFunctionParameter(allowImplicitSelf && parameters.length === 0);
      if (parameter.isFailure()) return parameter;
      parameters.push(parameter.unwrapOrThrow());

      if (!this.match("COMMA_SYMBOL")) break;
      if (this.check("RPAREN_SYMBOL")) break;
    }

    const rightParen = this.consume("RPAREN_SYMBOL");
    if (rightParen.isFailure()) return rightParen;

    return Result.success(parameters);
  }

  private parseFunctionParameter(allowImplicitSelf: boolean): Result<FunctionParameterNode, ParserError> {
    const name = this.consumeExpected("IDENTIFIER", "parameter name");
    if (name.isFailure()) return name;

    const nameToken = name.unwrapOrThrow();
    let annotation: TypeAnnotation | undefined;
    if (this.match("COLON_SYMBOL")) {
      const parsedAnnotation = this.parseTypeAnnotation("parameter type");
      if (parsedAnnotation.isFailure()) return parsedAnnotation;
      annotation = parsedAnnotation.unwrapOrThrow();
    } else if (!(allowImplicitSelf && nameToken.value === "self")) {
      return Result.failure({
        type: "UNEXPECTED_TOKEN",
        expected: "COLON_SYMBOL",
        got: this.current().isSome()
          ? this.unwrapOption(this.current(), "Cannot parse parameter.").type
          : "RPAREN_SYMBOL",
        position: nameToken.position,
        length: nameToken.value.length,
      });
    }

    return Result.success({
      type: "FUNCTION_PARAMETER",
      name: nameToken.value,
      namePosition: nameToken.position,
      nameLength: nameToken.value.length,
      ...(annotation ? { annotation } : {}),
    });
  }

  private parseTypeAnnotation(expected = "type name"): Result<TypeAnnotation, ParserError> {
    const typeName = this.consumeExpected("IDENTIFIER", expected);
    if (typeName.isFailure()) return typeName;

    const typeNameToken = typeName.unwrapOrThrow();
    return Result.success({
      name: typeNameToken.value,
      position: typeNameToken.position,
      length: typeNameToken.value.length,
    });
  }

  private parseReturnType(): Result<ReturnType, ParserError> {
    const inner = this.parseTypeAnnotation("function return type after `->`");
    if (inner.isFailure()) return inner;

    const innerAnnotation = inner.unwrapOrThrow();
    if (!this.match("QUESTION_SYMBOL")) return Result.success({ kind: "Plain", inner: innerAnnotation });

    if (this.check("IDENTIFIER")) {
      const error = this.parseTypeAnnotation("result error type after `?`");
      if (error.isFailure()) return error;

      return Result.success({
        kind: "Result",
        inner: innerAnnotation,
        error: error.unwrapOrThrow(),
      });
    }

    return Result.success({ kind: "Option", inner: innerAnnotation });
  }

  private parseVariableDeclaration(): Result<VariableDeclarationNode, ParserError> {
    const keyword = this.consume("LET_KEYWORD");
    if (keyword.isFailure()) return keyword;

    const name = this.consume("IDENTIFIER");
    if (name.isFailure()) return name;

    let annotation: TypeAnnotation | undefined;
    if (this.match("COLON_SYMBOL")) {
      const parsedAnnotation = this.parseTypeAnnotation("variable annotation type");
      if (parsedAnnotation.isFailure()) return parsedAnnotation;
      annotation = parsedAnnotation.unwrapOrThrow();
    }

    const equals = this.consume("ASSIGN_SYMBOL");
    if (equals.isFailure()) return equals;

    const value = this.parseExpression();
    if (value.isFailure()) return value;

    const semicolon = this.consume("SEMICOLON_SYMBOL");
    if (semicolon.isFailure()) return semicolon;

    const nameToken = name.unwrapOrThrow();
    return Result.success({
      type: "VARIABLE_DECLARATION",
      name: nameToken.value,
      namePosition: nameToken.position,
      nameLength: nameToken.value.length,
      ...(annotation ? { annotation } : {}),
      value: value.unwrapOrThrow(),
    });
  }

  private parseBlockStatement(): Result<BlockStatementNode, ParserError> {
    const body = this.parseBlockBody();
    if (body.isFailure()) return body;

    return Result.success({ type: "BLOCK_STATEMENT", body: body.unwrapOrThrow() });
  }

  private parseIfStatement(): Result<IfStatementNode, ParserError> {
    const keyword = this.consume("IF_KEYWORD");
    if (keyword.isFailure()) return keyword;

    const previousAllowStructLiteral = this.allowStructLiteral;
    this.allowStructLiteral = false;
    const condition = this.parseExpression();
    this.allowStructLiteral = previousAllowStructLiteral;
    if (condition.isFailure()) return condition;

    const thenBody = this.parseBlockBody();
    if (thenBody.isFailure()) return thenBody;

    return Result.success({
      type: "IF_STATEMENT",
      condition: condition.unwrapOrThrow(),
      thenBody: thenBody.unwrapOrThrow(),
    });
  }

  private parseReturnStatement(): Result<ReturnStatementNode, ParserError> {
    const keyword = this.consume("RETURN_KEYWORD");
    if (keyword.isFailure()) return keyword;
    const keywordToken = keyword.unwrapOrThrow();

    let value: Node | undefined;
    if (!this.check("SEMICOLON_SYMBOL")) {
      const expression = this.parseExpression();
      if (expression.isFailure()) return expression;
      value = expression.unwrapOrThrow();
    }

    const semicolon = this.consume("SEMICOLON_SYMBOL");
    if (semicolon.isFailure()) return semicolon;

    return Result.success({
      type: "RETURN_STATEMENT",
      position: keywordToken.position,
      length: keywordToken.value.length,
      ...(value ? { value } : {}),
    });
  }

  private parseExpressionStatement(): Result<AssignmentStatementNode | ExpressionStatementNode, ParserError> {
    const value = this.parseExpression();
    if (value.isFailure()) return value;
    const expression = value.unwrapOrThrow();

    const operatorToken = this.current();
    if (operatorToken.isSome() && ASSIGNMENT_OPERATORS.has(operatorToken.value.type)) {
      if (!this.isAssignmentTarget(expression)) {
        const span = this.spanForParsedNode(expression);
        return Result.failure({
          type: "UNEXPECTED_TOKEN",
          expected: "assignment target",
          got: "expression",
          position: span.position,
          length: span.length,
        });
      }

      const operator = this.advance();
      const assignedValue = this.parseExpression();
      if (assignedValue.isFailure()) return assignedValue;

      const semicolon = this.consume("SEMICOLON_SYMBOL");
      if (semicolon.isFailure()) return semicolon;

      return Result.success({
        type: "ASSIGNMENT_STATEMENT",
        target: expression,
        operator: this.unwrapOption(
          Option.fromNullable(ASSIGNMENT_OPERATORS.get(operator.type)),
          "Cannot parse an unknown assignment operator.",
        ),
        operatorPosition: operator.position,
        operatorLength: operator.value.length,
        value: assignedValue.unwrapOrThrow(),
      });
    }

    const semicolon = this.consume("SEMICOLON_SYMBOL");
    if (semicolon.isFailure()) return semicolon;

    return Result.success({ type: "EXPRESSION_STATEMENT", value: expression });
  }

  private parseBlockBody(): Result<Node[], ParserError> {
    const leftBrace = this.consume("LBRACE_SYMBOL");
    if (leftBrace.isFailure()) return leftBrace;

    const body: Node[] = [];
    while (!this.check("RBRACE_SYMBOL")) {
      if (this.isAtEnd()) {
        return Result.failure({ type: "UNEXPECTED_EOF", expected: "RBRACE_SYMBOL", position: this.eofPosition() });
      }

      const statement = this.parseDeclarationOrStatement();
      if (statement.isFailure()) return statement;

      body.push(statement.unwrapOrThrow());
    }

    const rightBrace = this.consume("RBRACE_SYMBOL");
    if (rightBrace.isFailure()) return rightBrace;

    return Result.success(body);
  }

  private parseExpression(minPrecedence = 0): Result<Node, ParserError> {
    let expression = this.parseUnary();
    if (expression.isFailure()) return expression;

    while (true) {
      const operator = this.current();
      if (operator.isNone()) break;

      const operatorToken = this.unwrapOption(operator, "Cannot parse an empty operator.");
      if (!BINARY_OPERATORS.has(operatorToken.type)) break;

      const precedence = PRECEDENCE.get(operatorToken.type) ?? 0;
      if (precedence < minPrecedence) break;

      this.advance();
      const right = this.parseExpression(operatorToken.type === "POW_SYMBOL" ? precedence : precedence + 1);
      if (right.isFailure()) return right;

      const binaryExpression: BinaryExpressionNode = {
        type: "BINARY_EXPRESSION",
        left: expression.unwrapOrThrow(),
        operator: operatorToken.value,
        right: right.unwrapOrThrow(),
      };
      expression = Result.success(binaryExpression);
    }

    return expression;
  }

  private parseUnary(): Result<Node, ParserError> {
    if (this.match("NOT_SYMBOL")) {
      const operator = this.previous();
      const value = this.parseUnary();
      if (value.isFailure()) return value;

      const unaryExpression: UnaryExpressionNode = {
        type: "UNARY_EXPRESSION",
        operator: operator.value,
        value: value.unwrapOrThrow(),
        position: operator.position,
        length: operator.value.length,
      };
      return Result.success(unaryExpression);
    }

    return this.parsePostfix();
  }

  private parsePostfix(): Result<Node, ParserError> {
    let expression = this.parsePrimary();
    if (expression.isFailure()) return expression;

    while (true) {
      if (this.match("SCOPE_SYMBOL")) {
        const member = this.consumeExpected("IDENTIFIER", "name after `::`");
        if (member.isFailure()) return member;

        const memberToken = member.unwrapOrThrow();
        const scopedAccess: ScopedAccessExpressionNode = {
          type: "SCOPED_ACCESS_EXPRESSION",
          object: expression.unwrapOrThrow(),
          member: memberToken.value,
          memberPosition: memberToken.position,
          memberLength: memberToken.value.length,
        };
        expression = Result.success(scopedAccess);
        continue;
      }

      if (this.match("DOT_SYMBOL")) {
        const member = this.consumeExpected("IDENTIFIER", "member name after `.`");
        if (member.isFailure()) return member;

        const memberToken = member.unwrapOrThrow();
        expression = Result.success({
          type: "MEMBER_ACCESS_EXPRESSION",
          object: expression.unwrapOrThrow(),
          member: memberToken.value,
          memberPosition: memberToken.position,
          memberLength: memberToken.value.length,
        });
        continue;
      }

      if (this.match("LPAREN_SYMBOL")) {
        const args = this.parseExpressionList("RPAREN_SYMBOL");
        if (args.isFailure()) return args;

        const rightParen = this.consume("RPAREN_SYMBOL");
        if (rightParen.isFailure()) return rightParen;
        const rightParenToken = rightParen.unwrapOrThrow();
        const callee = expression.unwrapOrThrow();
        const calleeSpan = this.spanForParsedNode(callee);
        const callExpression: CallExpressionNode = {
          type: "CALL_EXPRESSION",
          callee,
          args: args.unwrapOrThrow(),
          position: calleeSpan.position,
          length: rightParenToken.position + rightParenToken.value.length - calleeSpan.position,
        };
        expression = Result.success(callExpression);
        continue;
      }

      break;
    }

    return expression;
  }

  private parseExpressionList(endToken: TokenType): Result<Node[], ParserError> {
    const expressions: Node[] = [];
    if (this.check(endToken)) return Result.success(expressions);

    while (true) {
      const expression = this.parseExpression();
      if (expression.isFailure()) return expression;
      expressions.push(expression.unwrapOrThrow());

      if (!this.match("COMMA_SYMBOL")) break;
      if (this.check(endToken)) break;
    }

    return Result.success(expressions);
  }

  private parsePrimary(): Result<Node, ParserError> {
    if (this.match("NUMBER_LITERAL")) {
      const token = this.previous();
      const numberLiteral: NumberLiteralNode = {
        type: "NUMBER_LITERAL",
        value: Number(token.value),
        position: token.position,
        length: token.value.length,
      };
      return Result.success(numberLiteral);
    }

    if (this.match("BOOLEAN_LITERAL")) {
      const token = this.previous();
      const booleanLiteral: BooleanLiteralNode = {
        type: "BOOLEAN_LITERAL",
        value: token.value === "true",
        position: token.position,
        length: token.value.length,
      };
      return Result.success(booleanLiteral);
    }

    if (this.match("STRING_LITERAL")) {
      const token = this.previous();
      const stringLiteral: StringLiteralNode = {
        type: "STRING_LITERAL",
        value: JSON.parse(token.value) as string,
        position: token.position,
        length: token.value.length,
      };
      return Result.success(stringLiteral);
    }

    if (this.match("IDENTIFIER")) {
      const token = this.previous();
      if (this.allowStructLiteral && this.check("LBRACE_SYMBOL")) return this.parseStructLiteral(token);

      const identifier: IdentifierNode = {
        type: "IDENTIFIER",
        name: token.value,
        position: token.position,
        length: token.value.length,
      };
      return Result.success(identifier);
    }

    if (this.match("LPAREN_SYMBOL")) {
      const expression = this.parseExpression();
      if (expression.isFailure()) return expression;

      const rightParen = this.consume("RPAREN_SYMBOL");
      if (rightParen.isFailure()) return rightParen;

      return expression;
    }

    const token = this.current();
    if (token.isNone())
      return Result.failure({ type: "UNEXPECTED_EOF", expected: "expression", position: this.eofPosition() });

    const current = this.unwrapOption(token, "Cannot parse an empty expression.");
    return Result.failure({
      type: "UNEXPECTED_TOKEN",
      expected: "expression",
      got: current.type,
      position: current.position,
      length: current.value.length,
    });
  }

  private parseStructLiteral(typeName: Token): Result<StructLiteralExpressionNode, ParserError> {
    const leftBrace = this.consume("LBRACE_SYMBOL");
    if (leftBrace.isFailure()) return leftBrace;

    const fields: StructLiteralFieldNode[] = [];
    while (!this.check("RBRACE_SYMBOL")) {
      if (this.isAtEnd()) {
        return Result.failure({ type: "UNEXPECTED_EOF", expected: "RBRACE_SYMBOL", position: this.eofPosition() });
      }

      const name = this.consumeExpected("IDENTIFIER", "field name in struct literal");
      if (name.isFailure()) return name;
      const nameToken = name.unwrapOrThrow();

      const colon = this.consume("COLON_SYMBOL");
      if (colon.isFailure()) return colon;

      const value = this.parseExpression();
      if (value.isFailure()) return value;

      fields.push({
        type: "STRUCT_LITERAL_FIELD",
        name: nameToken.value,
        namePosition: nameToken.position,
        nameLength: nameToken.value.length,
        value: value.unwrapOrThrow(),
      });

      if (!this.match("COMMA_SYMBOL")) break;
    }

    const rightBrace = this.consume("RBRACE_SYMBOL");
    if (rightBrace.isFailure()) return rightBrace;

    return Result.success({
      type: "STRUCT_LITERAL_EXPRESSION",
      typeName: typeName.value,
      typeNamePosition: typeName.position,
      typeNameLength: typeName.value.length,
      fields,
    });
  }

  private spanForParsedNode(node: Node): { position: number; length: number } {
    switch (node.type) {
      case "IDENTIFIER":
      case "NUMBER_LITERAL":
      case "STRING_LITERAL":
      case "BOOLEAN_LITERAL":
        return { position: node.position, length: node.length };
      case "UNARY_EXPRESSION": {
        const value = this.spanForParsedNode(node.value);
        return { position: node.position, length: value.position + value.length - node.position };
      }
      case "BINARY_EXPRESSION": {
        const left = this.spanForParsedNode(node.left);
        const right = this.spanForParsedNode(node.right);
        return { position: left.position, length: right.position + right.length - left.position };
      }
      case "CALL_EXPRESSION":
        return { position: node.position, length: node.length };
      case "SCOPED_ACCESS_EXPRESSION":
      case "MEMBER_ACCESS_EXPRESSION": {
        const object = this.spanForParsedNode(node.object);
        return { position: object.position, length: node.memberPosition + node.memberLength - object.position };
      }
      case "STRUCT_LITERAL_EXPRESSION":
        return { position: node.typeNamePosition, length: node.typeNameLength };
      case "ASSIGNMENT_STATEMENT": {
        const target = this.spanForParsedNode(node.target);
        const value = this.spanForParsedNode(node.value);
        return { position: target.position, length: value.position + value.length - target.position };
      }
      case "VARIABLE_DECLARATION":
        return { position: node.namePosition, length: node.nameLength };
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
        return this.spanForParsedNode(node.value);
      case "BLOCK_STATEMENT":
      case "IF_STATEMENT":
      case "PROGRAM":
      case "STRUCT_LITERAL_FIELD":
        return { position: 0, length: 1 };
    }
  }

  private isAssignmentTarget(node: Node): node is AssignmentTargetNode {
    return node.type === "IDENTIFIER" || node.type === "MEMBER_ACCESS_EXPRESSION";
  }

  private unwrapOption<T>(option: Option<T>, message: string): T {
    if (option.isSome()) return option.value;

    throw new Error(message);
  }
}

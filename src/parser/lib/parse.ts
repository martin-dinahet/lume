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
import type { Token, TokenType } from "../../tokenizer";
import { BINARY_OPERATORS } from "../constants/binary-operators";
import { PRECEDENCE } from "../constants/precedence";
import type { ParserError } from "../types/parser-error";

export class Parser {
  private position = 0;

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
    if (this.check(type)) return Result.success(this.advance());

    const token = this.current();
    if (token.isNone()) return Result.failure({ type: "UNEXPECTED_EOF", expected: type, position: this.eofPosition() });

    const current = this.unwrapOption(token, "Cannot consume an empty token.");
    return Result.failure({
      type: "UNEXPECTED_TOKEN",
      expected: type,
      got: current.type,
      position: current.position,
      length: current.value.length,
    });
  }

  private parseProgram(): Result<ProgramNode, ParserError> {
    const body: Node[] = [];

    while (!this.isAtEnd()) {
      const statement = this.parseStatement();
      if (statement.isFailure()) return statement;

      body.push(statement.unwrapOrThrow());
    }

    return Result.success({ type: "PROGRAM", body });
  }

  private parseStatement(): Result<Node, ParserError> {
    if (this.check("LET_KEYWORD")) return this.parseVariableDeclaration();
    if (this.check("LBRACE_SYMBOL")) return this.parseBlockStatement();
    if (this.check("IF_KEYWORD")) return this.parseIfStatement();

    const token = this.current();
    if (token.isNone()) return Result.failure({ type: "UNEXPECTED_EOF", expected: "statement", position: this.eofPosition() });

    const current = this.unwrapOption(token, "Cannot parse an empty statement.");
    return Result.failure({
      type: "UNEXPECTED_TOKEN",
      expected: "statement",
      got: current.type,
      position: current.position,
      length: current.value.length,
    });
  }

  private parseVariableDeclaration(): Result<VariableDeclarationNode, ParserError> {
    const keyword = this.consume("LET_KEYWORD");
    if (keyword.isFailure()) return keyword;

    const name = this.consume("IDENTIFIER");
    if (name.isFailure()) return name;

    let annotation: TypeAnnotation | undefined;
    if (this.match("COLON_SYMBOL")) {
      const typeName = this.consume("IDENTIFIER");
      if (typeName.isFailure()) return typeName;

      const typeNameToken = typeName.unwrapOrThrow();
      annotation = {
        name: typeNameToken.value,
        position: typeNameToken.position,
        length: typeNameToken.value.length,
      };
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

    const condition = this.parseExpression();
    if (condition.isFailure()) return condition;

    const thenBody = this.parseBlockBody();
    if (thenBody.isFailure()) return thenBody;

    return Result.success({
      type: "IF_STATEMENT",
      condition: condition.unwrapOrThrow(),
      thenBody: thenBody.unwrapOrThrow(),
    });
  }

  private parseBlockBody(): Result<Node[], ParserError> {
    const leftBrace = this.consume("LBRACE_SYMBOL");
    if (leftBrace.isFailure()) return leftBrace;

    const body: Node[] = [];
    while (!this.check("RBRACE_SYMBOL")) {
      if (this.isAtEnd()) {
        return Result.failure({ type: "UNEXPECTED_EOF", expected: "RBRACE_SYMBOL", position: this.eofPosition() });
      }

      const statement = this.parseStatement();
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

    return this.parsePrimary();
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
    if (token.isNone()) return Result.failure({ type: "UNEXPECTED_EOF", expected: "expression", position: this.eofPosition() });

    const current = this.unwrapOption(token, "Cannot parse an empty expression.");
    return Result.failure({
      type: "UNEXPECTED_TOKEN",
      expected: "expression",
      got: current.type,
      position: current.position,
      length: current.value.length,
    });
  }

  private unwrapOption<T>(option: Option<T>, message: string): T {
    if (option.isSome()) return option.value;

    throw new Error(message);
  }
}

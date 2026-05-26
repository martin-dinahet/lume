import { err, ok, type Result } from "@punpun-dev/ts-result";
import type { FnParam, Node, PrimitiveTypeName, TypeReference } from "../../ast";
import type { Token, TokenType } from "../../tokenizer";
import { BINARY_OPERATORS } from "../constants/binary-operators";
import type { ParserError } from "../types/parser-error";

export function parse(tokens: Token[]): Result<Node, ParserError> {
  let position = 0;

  function current(): Token | undefined {
    return tokens[position];
  }

  function isAtEnd(): boolean {
    return position >= tokens.length;
  }

  function advance(): Token {
    const token = current();
    if (!token) throw new Error("Cannot advance past the end of the token stream.");

    position += 1;
    return token;
  }

  function previous(): Token {
    const token = tokens[position - 1];
    if (!token) throw new Error("Cannot read a previous token before parsing starts.");

    return token;
  }

  function check(type: TokenType): boolean {
    return current()?.type === type;
  }

  function match(type: TokenType): boolean {
    if (!check(type)) return false;

    advance();
    return true;
  }

  function consume(type: TokenType): Result<Token, ParserError> {
    if (check(type)) return ok(advance());

    const token = current();
    if (!token) return err({ type: "UNEXPECTED_EOF" });

    return err({ type: "UNEXPECTED_TOKEN", expected: type, got: token.type, position: token.position });
  }

  function isBinaryOperator(): boolean {
    const token = current();
    return token ? BINARY_OPERATORS.has(token.type) : false;
  }

  function parseProgram(): Result<Node, ParserError> {
    const body: Node[] = [];

    while (!isAtEnd()) {
      const statement = parseStatement();
      if (statement.isErr()) return statement;

      body.push(statement.unwrap());
    }

    return ok({ type: "PROGRAM", body });
  }

  function parseStatement(): Result<Node, ParserError> {
    if (match("FN_KEYWORD")) return parseFunctionDeclaration();
    if (match("RETURN_KEYWORD")) return parseReturnStatement();

    return parseExpressionStatement();
  }

  function parseFunctionDeclaration(): Result<Node, ParserError> {
    const name = consume("IDENTIFIER");
    if (name.isErr()) return name;
    const nameToken = name.unwrap();

    const leftParen = consume("LPAREN_SYMBOL");
    if (leftParen.isErr()) return leftParen;

    const params = parseParams();
    if (params.isErr()) return params;

    const rightParen = consume("RPAREN_SYMBOL");
    if (rightParen.isErr()) return rightParen;

    const arrow = consume("THIN_ARROW_SYMBOL");
    if (arrow.isErr()) return arrow;

    const returnType = parseTypeReference();
    if (returnType.isErr()) return returnType;

    const leftBrace = consume("LBRACE_SYMBOL");
    if (leftBrace.isErr()) return leftBrace;

    const body: Node[] = [];
    while (!check("RBRACE_SYMBOL")) {
      if (isAtEnd()) return err({ type: "UNEXPECTED_EOF" });

      const statement = parseStatement();
      if (statement.isErr()) return statement;

      body.push(statement.unwrap());
    }

    const rightBrace = consume("RBRACE_SYMBOL");
    if (rightBrace.isErr()) return rightBrace;

    return ok({
      type: "FN_DECLARATION",
      name: nameToken.value,
      params: params.unwrap(),
      returnType: returnType.unwrap(),
      body,
    });
  }

  function parseParams(): Result<FnParam[], ParserError> {
    const params: FnParam[] = [];

    if (check("RPAREN_SYMBOL")) return ok(params);

    do {
      const param = consume("IDENTIFIER");
      if (param.isErr()) return param;

      const colon = consume("COLON_SYMBOL");
      if (colon.isErr()) return colon;

      const paramType = parseTypeReference();
      if (paramType.isErr()) return paramType;

      params.push({ name: param.unwrap().value, valueType: paramType.unwrap() });
    } while (match("COMMA_SYMBOL"));

    return ok(params);
  }

  function parseTypeReference(): Result<TypeReference, ParserError> {
    const name = consume("IDENTIFIER");
    if (name.isErr()) return name;
    const nameToken = name.unwrap();

    if (nameToken.value === "Result" && match("LT_SYMBOL")) {
      const args: TypeReference[] = [];

      do {
        const arg = parseTypeReference();
        if (arg.isErr()) return arg;

        args.push(arg.unwrap());
      } while (match("COMMA_SYMBOL"));

      const rightAngle = consume("GT_SYMBOL");
      if (rightAngle.isErr()) return rightAngle;

      return ok({ type: "GENERIC_TYPE", name: "Result", args });
    }

    return ok({ type: "PRIMITIVE_TYPE", name: nameToken.value as PrimitiveTypeName });
  }

  function parseReturnStatement(): Result<Node, ParserError> {
    const value = parseExpression();
    if (value.isErr()) return value;

    const semicolon = consume("SEMICOLON_SYMBOL");
    if (semicolon.isErr()) return semicolon;

    return ok({ type: "RETURN_STATEMENT", value: value.unwrap() });
  }

  function parseExpressionStatement(): Result<Node, ParserError> {
    const value = parseExpression();
    if (value.isErr()) return value;

    const semicolon = consume("SEMICOLON_SYMBOL");
    if (semicolon.isErr()) return semicolon;

    return ok({ type: "EXPRESSION_STATEMENT", value: value.unwrap() });
  }

  function parseExpression(): Result<Node, ParserError> {
    let expression = parsePrimary();
    if (expression.isErr()) return expression;

    while (isBinaryOperator()) {
      const operator = advance();
      const right = parsePrimary();
      if (right.isErr()) return right;

      expression = ok({
        type: "BINARY_EXPRESSION",
        left: expression.unwrap(),
        operator: operator.value,
        right: right.unwrap(),
      });
    }

    return expression;
  }

  function parsePrimary(): Result<Node, ParserError> {
    if (match("STRING_LITERAL")) {
      const token = previous();
      return ok({ type: "STRING_LITERAL", value: token.value.slice(1, -1) });
    }

    if (match("NUMBER_LITERAL")) {
      const token = previous();
      return ok({ type: "NUMBER_LITERAL", value: Number(token.value) });
    }

    if (match("IDENTIFIER")) {
      const identifier = previous();

      if (match("LPAREN_SYMBOL")) return finishCall(identifier);

      return ok({ type: "IDENTIFIER", name: identifier.value });
    }

    if (match("LPAREN_SYMBOL")) {
      const expression = parseExpression();
      if (expression.isErr()) return expression;

      const rightParen = consume("RPAREN_SYMBOL");
      if (rightParen.isErr()) return rightParen;

      return expression;
    }

    const token = current();
    if (!token) return err({ type: "UNEXPECTED_EOF" });

    return err({ type: "UNEXPECTED_TOKEN", expected: "expression", got: token.type, position: token.position });
  }

  function finishCall(callee: Token): Result<Node, ParserError> {
    const args: Node[] = [];

    if (!check("RPAREN_SYMBOL")) {
      do {
        const arg = parseExpression();
        if (arg.isErr()) return arg;

        args.push(arg.unwrap());
      } while (match("COMMA_SYMBOL"));
    }

    const rightParen = consume("RPAREN_SYMBOL");
    if (rightParen.isErr()) return rightParen;

    return ok({ type: "CALL_EXPRESSION", callee: callee.value, args });
  }

  return parseProgram();
}

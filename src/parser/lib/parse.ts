import { err, ok, type Result } from "@punpun-dev/ts-result";
import type { Node, TypeAnnotation } from "../../ast";
import type { Token, TokenType } from "../../tokenizer";
import { BINARY_OPERATORS } from "../constants/binary-operators";
import { PRECEDENCE } from "../constants/precedence";
import type { ParserError } from "../types/parser-error";

export function parse(tokens: Token[], sourceLength = 0): Result<Node, ParserError> {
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

  function eofPosition(): number {
    const token = tokens[position - 1];
    if (!token) return sourceLength;

    return token.position + token.value.length;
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
    if (!token) return err({ type: "UNEXPECTED_EOF", expected: type, position: eofPosition() });

    return err({
      type: "UNEXPECTED_TOKEN",
      expected: type,
      got: token.type,
      position: token.position,
      length: token.value.length,
    });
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
    if (check("LET_KEYWORD")) return parseVariableDeclaration();
    if (check("LBRACE_SYMBOL")) return parseBlockStatement();
    if (check("IF_KEYWORD")) return parseIfStatement();

    const token = current();
    if (!token) return err({ type: "UNEXPECTED_EOF", expected: "statement", position: eofPosition() });

    return err({
      type: "UNEXPECTED_TOKEN",
      expected: "statement",
      got: token.type,
      position: token.position,
      length: token.value.length,
    });
  }

  function parseVariableDeclaration(): Result<Node, ParserError> {
    const keyword = consume("LET_KEYWORD");
    if (keyword.isErr()) return keyword;

    const name = consume("IDENTIFIER");
    if (name.isErr()) return name;

    let annotation: TypeAnnotation | undefined;
    if (match("COLON_SYMBOL")) {
      const typeName = consume("IDENTIFIER");
      if (typeName.isErr()) return typeName;

      const typeNameToken = typeName.unwrap();
      annotation = {
        name: typeNameToken.value,
        position: typeNameToken.position,
        length: typeNameToken.value.length,
      };
    }

    const equals = consume("ASSIGN_SYMBOL");
    if (equals.isErr()) return equals;

    const value = parseExpression();
    if (value.isErr()) return value;

    const semicolon = consume("SEMICOLON_SYMBOL");
    if (semicolon.isErr()) return semicolon;

    const nameToken = name.unwrap();
    return ok({
      type: "VARIABLE_DECLARATION",
      name: nameToken.value,
      namePosition: nameToken.position,
      nameLength: nameToken.value.length,
      ...(annotation ? { annotation } : {}),
      value: value.unwrap(),
    });
  }

  function parseBlockStatement(): Result<Node, ParserError> {
    const body = parseBlockBody();
    if (body.isErr()) return body;

    return ok({ type: "BLOCK_STATEMENT", body: body.unwrap() });
  }

  function parseIfStatement(): Result<Node, ParserError> {
    const keyword = consume("IF_KEYWORD");
    if (keyword.isErr()) return keyword;

    const condition = parseExpression();
    if (condition.isErr()) return condition;

    const thenBody = parseBlockBody();
    if (thenBody.isErr()) return thenBody;

    return ok({
      type: "IF_STATEMENT",
      condition: condition.unwrap(),
      thenBody: thenBody.unwrap(),
    });
  }

  function parseBlockBody(): Result<Node[], ParserError> {
    const leftBrace = consume("LBRACE_SYMBOL");
    if (leftBrace.isErr()) return leftBrace;

    const body: Node[] = [];
    while (!check("RBRACE_SYMBOL")) {
      if (isAtEnd()) return err({ type: "UNEXPECTED_EOF", expected: "RBRACE_SYMBOL", position: eofPosition() });

      const statement = parseStatement();
      if (statement.isErr()) return statement;

      body.push(statement.unwrap());
    }

    const rightBrace = consume("RBRACE_SYMBOL");
    if (rightBrace.isErr()) return rightBrace;

    return ok(body);
  }

  function parseExpression(minPrecedence = 0): Result<Node, ParserError> {
    let expression = parseUnary();
    if (expression.isErr()) return expression;

    while (true) {
      const operator = current();
      if (!operator || !BINARY_OPERATORS.has(operator.type)) break;

      const precedence = PRECEDENCE.get(operator.type) ?? 0;
      if (precedence < minPrecedence) break;

      advance();
      const right = parseExpression(operator.type === "POW_SYMBOL" ? precedence : precedence + 1);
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

  function parseUnary(): Result<Node, ParserError> {
    if (match("NOT_SYMBOL")) {
      const operator = previous();
      const value = parseUnary();
      if (value.isErr()) return value;

      return ok({
        type: "UNARY_EXPRESSION",
        operator: operator.value,
        value: value.unwrap(),
        position: operator.position,
        length: operator.value.length,
      });
    }

    return parsePrimary();
  }

  function parsePrimary(): Result<Node, ParserError> {
    if (match("NUMBER_LITERAL")) {
      const token = previous();
      return ok({
        type: "NUMBER_LITERAL",
        value: Number(token.value),
        position: token.position,
        length: token.value.length,
      });
    }

    if (match("BOOLEAN_LITERAL")) {
      const token = previous();
      return ok({
        type: "BOOLEAN_LITERAL",
        value: token.value === "true",
        position: token.position,
        length: token.value.length,
      });
    }

    if (match("STRING_LITERAL")) {
      const token = previous();
      return ok({
        type: "STRING_LITERAL",
        value: JSON.parse(token.value) as string,
        position: token.position,
        length: token.value.length,
      });
    }

    if (match("IDENTIFIER")) {
      const identifier = previous();
      return ok({
        type: "IDENTIFIER",
        name: identifier.value,
        position: identifier.position,
        length: identifier.value.length,
      });
    }

    if (match("LPAREN_SYMBOL")) {
      const expression = parseExpression();
      if (expression.isErr()) return expression;

      const rightParen = consume("RPAREN_SYMBOL");
      if (rightParen.isErr()) return rightParen;

      return expression;
    }

    const token = current();
    if (!token) return err({ type: "UNEXPECTED_EOF", expected: "expression", position: eofPosition() });

    return err({
      type: "UNEXPECTED_TOKEN",
      expected: "expression",
      got: token.type,
      position: token.position,
      length: token.value.length,
    });
  }

  return parseProgram();
}

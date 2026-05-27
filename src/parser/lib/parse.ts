import { err, ok, type Result } from "@punpun-dev/ts-result";
import {
  PRIMITIVE_TYPE_NAMES,
  type EnumVariant,
  type FnParam,
  type ImplMethod,
  type MatchArm,
  type MatchExpressionArm,
  type Node,
  type StructField,
  type TypeReference,
} from "../../ast";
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
    if (match("FN_KEYWORD")) {
      const declaration = parseFunctionDeclaration();
      if (declaration.isErr()) return declaration;

      match("SEMICOLON_SYMBOL");
      return declaration;
    }
    if (match("STRUCT_KEYWORD")) return parseStructDeclaration();
    if (match("ENUM_KEYWORD")) return parseEnumDeclaration();
    if (match("IMPL_KEYWORD")) return parseImplDeclaration();
    if (match("RETURN_KEYWORD")) return parseReturnStatement();
    if (match("LET_KEYWORD")) return parseVariableDeclaration("let");
    if (match("CONST_KEYWORD")) return parseVariableDeclaration("const");
    if (match("IF_KEYWORD")) return parseIfStatement();
    if (match("MATCH_KEYWORD")) {
      const statement = parseMatchStatement();
      if (statement.isErr()) return statement;

      match("SEMICOLON_SYMBOL");
      return statement;
    }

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

    const optionType = match("QUESTION_SYMBOL") && check("LBRACE_SYMBOL") ? returnType : ok(undefined);
    if (optionType.isErr()) return optionType;

    const errorType =
      !optionType.unwrap() && previous()?.type === "QUESTION_SYMBOL" ? parseTypeReference() : ok(undefined);
    if (errorType.isErr()) return errorType;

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
      errorType: errorType.unwrap(),
      optionType: optionType.unwrap(),
      body,
    });
  }

  function parseStructDeclaration(): Result<Node, ParserError> {
    const name = consume("IDENTIFIER");
    if (name.isErr()) return name;

    const leftBrace = consume("LBRACE_SYMBOL");
    if (leftBrace.isErr()) return leftBrace;

    const fields: StructField[] = [];
    while (!check("RBRACE_SYMBOL")) {
      if (isAtEnd()) return err({ type: "UNEXPECTED_EOF" });

      const fieldName = consume("IDENTIFIER");
      if (fieldName.isErr()) return fieldName;

      const colon = consume("COLON_SYMBOL");
      if (colon.isErr()) return colon;

      const fieldType = parseTypeReference();
      if (fieldType.isErr()) return fieldType;

      fields.push({ name: fieldName.unwrap().value, valueType: fieldType.unwrap() });
      match("COMMA_SYMBOL");
    }

    const rightBrace = consume("RBRACE_SYMBOL");
    if (rightBrace.isErr()) return rightBrace;

    return ok({ type: "STRUCT_DECLARATION", name: name.unwrap().value, fields });
  }

  function parseEnumDeclaration(): Result<Node, ParserError> {
    const name = consume("IDENTIFIER");
    if (name.isErr()) return name;

    const leftBrace = consume("LBRACE_SYMBOL");
    if (leftBrace.isErr()) return leftBrace;

    const variants: EnumVariant[] = [];
    while (!check("RBRACE_SYMBOL")) {
      if (isAtEnd()) return err({ type: "UNEXPECTED_EOF" });

      const variantName = consume("IDENTIFIER");
      if (variantName.isErr()) return variantName;

      let payloadType: TypeReference | undefined;
      if (match("LPAREN_SYMBOL")) {
        const parsedPayloadType = parseTypeReference();
        if (parsedPayloadType.isErr()) return parsedPayloadType;

        payloadType = parsedPayloadType.unwrap();

        const rightParen = consume("RPAREN_SYMBOL");
        if (rightParen.isErr()) return rightParen;
      }

      variants.push({ name: variantName.unwrap().value, payloadType });
      match("COMMA_SYMBOL");
    }

    const rightBrace = consume("RBRACE_SYMBOL");
    if (rightBrace.isErr()) return rightBrace;

    return ok({ type: "ENUM_DECLARATION", name: name.unwrap().value, variants });
  }

  function parseImplDeclaration(): Result<Node, ParserError> {
    const firstName = consume("IDENTIFIER");
    if (firstName.isErr()) return firstName;

    if (match("FOR_KEYWORD")) {
      const targetType = parseTypeReference();
      if (targetType.isErr()) return targetType;

      const leftBrace = consume("LBRACE_SYMBOL");
      if (leftBrace.isErr()) return leftBrace;

      const rightBrace = consume("RBRACE_SYMBOL");
      if (rightBrace.isErr()) return rightBrace;

      return ok({ type: "IMPL_DECLARATION", traitName: firstName.unwrap().value, targetType: targetType.unwrap() });
    }

    const targetType = primitiveOrNamedType(firstName.unwrap().value);

    const leftBrace = consume("LBRACE_SYMBOL");
    if (leftBrace.isErr()) return leftBrace;

    const methods: ImplMethod[] = [];
    while (!check("RBRACE_SYMBOL")) {
      if (isAtEnd()) return err({ type: "UNEXPECTED_EOF" });

      const method = parseImplMethod();
      if (method.isErr()) return method;

      methods.push(method.unwrap());
    }

    const rightBrace = consume("RBRACE_SYMBOL");
    if (rightBrace.isErr()) return rightBrace;

    return ok({ type: "IMPL_BLOCK", targetType, methods });
  }

  function parseImplMethod(): Result<ImplMethod, ParserError> {
    const isStatic = match("STATIC_KEYWORD");

    const fnKeyword = consume("FN_KEYWORD");
    if (fnKeyword.isErr()) return fnKeyword;

    const name = consume("IDENTIFIER");
    if (name.isErr()) return name;
    const nameToken = name.unwrap();

    const leftParen = consume("LPAREN_SYMBOL");
    if (leftParen.isErr()) return leftParen;

    const params = parseParams({ allowUntypedSelf: !isStatic });
    if (params.isErr()) return params;

    const rightParen = consume("RPAREN_SYMBOL");
    if (rightParen.isErr()) return rightParen;

    const arrow = consume("THIN_ARROW_SYMBOL");
    if (arrow.isErr()) return arrow;

    const returnType = parseTypeReference();
    if (returnType.isErr()) return returnType;

    const optionType = match("QUESTION_SYMBOL") && check("LBRACE_SYMBOL") ? returnType : ok(undefined);
    if (optionType.isErr()) return optionType;

    const errorType =
      !optionType.unwrap() && previous()?.type === "QUESTION_SYMBOL" ? parseTypeReference() : ok(undefined);
    if (errorType.isErr()) return errorType;

    const leftBraceBody = consume("LBRACE_SYMBOL");
    if (leftBraceBody.isErr()) return leftBraceBody;

    const body: Node[] = [];
    while (!check("RBRACE_SYMBOL")) {
      if (isAtEnd()) return err({ type: "UNEXPECTED_EOF" });

      const statement = parseStatement();
      if (statement.isErr()) return statement;

      body.push(statement.unwrap());
    }

    const rightBraceBody = consume("RBRACE_SYMBOL");
    if (rightBraceBody.isErr()) return rightBraceBody;

    return ok({
      name: nameToken.value,
      isStatic,
      params: params.unwrap(),
      returnType: returnType.unwrap(),
      errorType: errorType.unwrap(),
      optionType: optionType.unwrap(),
      body,
    });
  }

  function parseParams(options: { allowUntypedSelf?: boolean } = {}): Result<FnParam[], ParserError> {
    const params: FnParam[] = [];

    if (check("RPAREN_SYMBOL")) return ok(params);

    do {
      const param = consume("IDENTIFIER");
      if (param.isErr()) return param;

      if (
        options.allowUntypedSelf &&
        params.length === 0 &&
        param.unwrap().value === "self" &&
        !check("COLON_SYMBOL")
      ) {
        params.push({ name: "self", valueType: { type: "NAMED_TYPE", name: "self" } });
        continue;
      }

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

    if ((nameToken.value === "Result" || nameToken.value === "Option") && match("LT_SYMBOL")) {
      const args: TypeReference[] = [];

      do {
        const arg = parseTypeReference();
        if (arg.isErr()) return arg;

        args.push(arg.unwrap());
      } while (match("COMMA_SYMBOL"));

      const rightAngle = consume("GT_SYMBOL");
      if (rightAngle.isErr()) return rightAngle;

      return ok({ type: "GENERIC_TYPE", name: nameToken.value, args });
    }

    return ok(primitiveOrNamedType(nameToken.value));
  }

  function primitiveOrNamedType(name: string): TypeReference {
    if (PRIMITIVE_TYPE_NAMES.has(name as never)) return { type: "PRIMITIVE_TYPE", name: name as never };

    return { type: "NAMED_TYPE", name };
  }

  function parseReturnStatement(): Result<Node, ParserError> {
    const value = parseExpression();
    if (value.isErr()) return value;

    const semicolon = consume("SEMICOLON_SYMBOL");
    if (semicolon.isErr()) return semicolon;

    return ok({ type: "RETURN_STATEMENT", value: value.unwrap() });
  }

  function parseVariableDeclaration(kind: "let" | "const"): Result<Node, ParserError> {
    const name = consume("IDENTIFIER");
    if (name.isErr()) return name;

    const equals = consume("ASSIGN_SYMBOL");
    if (equals.isErr()) return equals;

    const value = parseExpression();
    if (value.isErr()) return value;

    const semicolon = consume("SEMICOLON_SYMBOL");
    if (semicolon.isErr()) return semicolon;

    return ok({ type: "VARIABLE_DECLARATION", kind, name: name.unwrap().value, value: value.unwrap() });
  }

  function parseIfStatement(): Result<Node, ParserError> {
    const condition = parseExpression();
    if (condition.isErr()) return condition;

    const thenBody = parseBranchBody();
    if (thenBody.isErr()) return thenBody;

    const elseBody = match("ELSE_KEYWORD") ? parseBranchBody() : ok(undefined);
    if (elseBody.isErr()) return elseBody;

    return ok({
      type: "IF_STATEMENT",
      condition: condition.unwrap(),
      thenBody: thenBody.unwrap(),
      elseBody: elseBody.unwrap(),
    });
  }

  function parseMatchStatement(): Result<Node, ParserError> {
    const value = parseExpression();
    if (value.isErr()) return value;

    const leftBrace = consume("LBRACE_SYMBOL");
    if (leftBrace.isErr()) return leftBrace;

    const arms: MatchArm[] = [];
    while (!check("RBRACE_SYMBOL")) {
      if (isAtEnd()) return err({ type: "UNEXPECTED_EOF" });

      const pattern = parseMatchPattern();
      if (pattern.isErr()) return pattern;

      const arrow = consume("ARROW_SYMBOL");
      if (arrow.isErr()) return arrow;

      const body = parseMatchStatementArmBody();
      if (body.isErr()) return body;

      arms.push({ pattern: pattern.unwrap(), body: body.unwrap() });
      match("COMMA_SYMBOL");
    }

    const rightBrace = consume("RBRACE_SYMBOL");
    if (rightBrace.isErr()) return rightBrace;

    return ok({ type: "MATCH_STATEMENT", value: value.unwrap(), arms });
  }

  function parseMatchExpression(): Result<Node, ParserError> {
    const value = parseExpression();
    if (value.isErr()) return value;

    const leftBrace = consume("LBRACE_SYMBOL");
    if (leftBrace.isErr()) return leftBrace;

    const arms: MatchExpressionArm[] = [];
    while (!check("RBRACE_SYMBOL")) {
      if (isAtEnd()) return err({ type: "UNEXPECTED_EOF" });

      const pattern = parseMatchPattern();
      if (pattern.isErr()) return pattern;

      const arrow = consume("ARROW_SYMBOL");
      if (arrow.isErr()) return arrow;

      const armValue = parseExpression();
      if (armValue.isErr()) return armValue;

      arms.push({ pattern: pattern.unwrap(), value: armValue.unwrap() });
      match("COMMA_SYMBOL");
    }

    const rightBrace = consume("RBRACE_SYMBOL");
    if (rightBrace.isErr()) return rightBrace;

    return ok({ type: "MATCH_EXPRESSION", value: value.unwrap(), arms });
  }

  function parseMatchPattern(): Result<MatchArm["pattern"], ParserError> {
    const name = consume("IDENTIFIER");
    if (name.isErr()) return name;

    const value = name.unwrap().value;
    if (value === "None") return ok({ type: "NONE_PATTERN" });

    if (match("LPAREN_SYMBOL")) {
      const binding = consume("IDENTIFIER");
      if (binding.isErr()) return binding;

      const rightParen = consume("RPAREN_SYMBOL");
      if (rightParen.isErr()) return rightParen;

      return ok({ type: "ENUM_VARIANT_PATTERN", variant: value, binding: binding.unwrap().value });
    }

    if (startsWithUppercase(value)) return ok({ type: "ENUM_VARIANT_PATTERN", variant: value });

    return ok({ type: "BINDING_PATTERN", name: value });
  }

  function startsWithUppercase(value: string): boolean {
    return /^[A-Z]/.test(value);
  }

  function parseMatchStatementArmBody(): Result<Node[], ParserError> {
    if (check("LBRACE_SYMBOL")) return parseBranchBody();

    const value = parseExpression();
    if (value.isErr()) return value;

    match("SEMICOLON_SYMBOL");
    return ok([{ type: "EXPRESSION_STATEMENT", value: value.unwrap() }]);
  }

  function parseBranchBody(): Result<Node[], ParserError> {
    if (match("LBRACE_SYMBOL")) {
      const body: Node[] = [];

      while (!check("RBRACE_SYMBOL")) {
        if (isAtEnd()) return err({ type: "UNEXPECTED_EOF" });

        const statement = parseStatement();
        if (statement.isErr()) return statement;

        body.push(statement.unwrap());
      }

      const rightBrace = consume("RBRACE_SYMBOL");
      if (rightBrace.isErr()) return rightBrace;

      return ok(body);
    }

    const statement = parseStatement();
    if (statement.isErr()) return statement;

    return ok([statement.unwrap()]);
  }

  function parseExpressionStatement(): Result<Node, ParserError> {
    const value = parseExpression();
    if (value.isErr()) return value;

    const semicolon = consume("SEMICOLON_SYMBOL");
    if (semicolon.isErr()) return semicolon;

    return ok({ type: "EXPRESSION_STATEMENT", value: value.unwrap() });
  }

  function parseExpression(): Result<Node, ParserError> {
    let expression = parsePostfixExpression();
    if (expression.isErr()) return expression;

    while (isBinaryOperator()) {
      const operator = advance();
      const right = parsePostfixExpression();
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

  function parsePostfixExpression(): Result<Node, ParserError> {
    let expression = parsePrimary();
    if (expression.isErr()) return expression;

    while (match("DOT_SYMBOL") || match("QUESTION_SYMBOL")) {
      if (previous().type === "QUESTION_SYMBOL") {
        expression = ok({ type: "PROPAGATE_EXPRESSION", value: expression.unwrap() });
        continue;
      }

      const method = consume("IDENTIFIER");
      if (method.isErr()) return method;

      if (!match("LPAREN_SYMBOL")) {
        expression = ok({
          type: "FIELD_ACCESS_EXPRESSION",
          receiver: expression.unwrap(),
          field: method.unwrap().value,
        });
        continue;
      }

      const args = parseArgs();
      if (args.isErr()) return args;

      const rightParen = consume("RPAREN_SYMBOL");
      if (rightParen.isErr()) return rightParen;

      expression = ok({
        type: "METHOD_CALL_EXPRESSION",
        receiver: expression.unwrap(),
        method: method.unwrap().value,
        args: args.unwrap(),
      });
    }

    return expression;
  }

  function parsePrimary(): Result<Node, ParserError> {
    if (match("MATCH_KEYWORD")) return parseMatchExpression();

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

      if (identifier.value === "None") return ok({ type: "NONE_LITERAL" });
      if (identifier.value === "Ok") return finishEnumValue("OK_LITERAL");
      if (identifier.value === "Err") return finishEnumValue("ERR_LITERAL");
      if (identifier.value === "Some") return finishEnumValue("SOME_LITERAL");

      if (match("DOUBLE_COLON_SYMBOL")) return finishNamespacedExpression(identifier);
      if (match("LPAREN_SYMBOL")) return finishCall(identifier);
      if (startsWithUppercase(identifier.value) && match("LBRACE_SYMBOL")) return finishStructLiteral(identifier);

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
    const args = parseArgs();
    if (args.isErr()) return args;

    const rightParen = consume("RPAREN_SYMBOL");
    if (rightParen.isErr()) return rightParen;

    return ok({ type: "CALL_EXPRESSION", callee: callee.value, args: args.unwrap() });
  }

  function finishNamespacedExpression(namespace: Token): Result<Node, ParserError> {
    const member = consume("IDENTIFIER");
    if (member.isErr()) return member;

    if (match("LPAREN_SYMBOL")) {
      const args = parseArgs();
      if (args.isErr()) return args;

      const rightParen = consume("RPAREN_SYMBOL");
      if (rightParen.isErr()) return rightParen;

      return ok({
        type: "STATIC_CALL_EXPRESSION",
        namespace: namespace.value,
        member: member.unwrap().value,
        args: args.unwrap(),
      });
    }

    return ok({ type: "STATIC_CALL_EXPRESSION", namespace: namespace.value, member: member.unwrap().value, args: [] });
  }

  function finishEnumValue(type: "OK_LITERAL" | "ERR_LITERAL" | "SOME_LITERAL"): Result<Node, ParserError> {
    const leftParen = consume("LPAREN_SYMBOL");
    if (leftParen.isErr()) return leftParen;

    const value = parseExpression();
    if (value.isErr()) return value;

    const rightParen = consume("RPAREN_SYMBOL");
    if (rightParen.isErr()) return rightParen;

    return ok({ type, value: value.unwrap() });
  }

  function parseArgs(): Result<Node[], ParserError> {
    const args: Node[] = [];

    if (check("RPAREN_SYMBOL")) return ok(args);

    do {
      const arg = parseExpression();
      if (arg.isErr()) return arg;

      args.push(arg.unwrap());
    } while (match("COMMA_SYMBOL"));

    return ok(args);
  }

  function finishStructLiteral(name: Token): Result<Node, ParserError> {
    const fields: Extract<Node, { type: "STRUCT_LITERAL" }>["fields"] = [];

    if (check("RBRACE_SYMBOL")) {
      advance();
      return ok({ type: "STRUCT_LITERAL", name: name.value, fields });
    }

    do {
      const fieldName = consume("IDENTIFIER");
      if (fieldName.isErr()) return fieldName;

      const colon = consume("COLON_SYMBOL");
      if (colon.isErr()) return colon;

      const value = parseExpression();
      if (value.isErr()) return value;

      fields.push({ name: fieldName.unwrap().value, value: value.unwrap() });
    } while (match("COMMA_SYMBOL"));

    const rightBrace = consume("RBRACE_SYMBOL");
    if (rightBrace.isErr()) return rightBrace;

    return ok({ type: "STRUCT_LITERAL", name: name.value, fields });
  }

  return parseProgram();
}

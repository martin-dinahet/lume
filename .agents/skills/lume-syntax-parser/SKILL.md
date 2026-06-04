---
name: lume-syntax-parser
description: Tokenizer, AST, and parser workflow for Lume. Use when adding or changing Lume tokens, grammar, expressions, statements, precedence, associativity, source spans, or AST node shapes.
---

# Lume Syntax And Parser

Use this skill for syntax work before typechecking or transpiling.

## Files

- Token kinds: `src/tokenizer/types/token-type.ts`
- Token regex order: `src/tokenizer/constants/token-patterns.ts`
- Tokenizer loop: `src/tokenizer/lib/tokenize.ts`
- AST node union: `src/ast/types/node.ts`
- Parser: `src/parser/lib/parse.ts`
- Binary operator support: `src/parser/constants/binary-operators.ts`
- Precedence table: `src/parser/constants/precedence.ts`
- Parser errors: `src/parser/types/parser-error.ts`

## Tokenizer Rules

- Add the `TokenType` union member first, then add its regex to `TOKEN_PATTERNS`.
- Put longer or more specific regexes before shorter overlapping ones. Example: `**` must stay before `*`.
- Use word boundaries for keywords so `letdown` remains an identifier.
- Keep token values raw; parsing should decide semantic value.

## Parser Rules

- Preserve spans on identifiers, literals, annotations, and any new syntax that can be underlined.
- User mistakes return `ParserError`; thrown errors are only for impossible parser-internal misuse.
- Add new expression forms in `parsePrimary` unless they are precedence-driven operators.
- For binary operators, update both `BINARY_OPERATORS` and `PRECEDENCE`.
- Exponentiation is currently right-associative; other binary operators are left-associative.
- If adding statements beyond `let`, update `parseProgram`, AST, typechecker, transpiler, tests, and diagnostics.

## AST Checklist

- Add a discriminated union variant with `type: "NAME"`.
- Include only semantic fields plus position/length fields needed for diagnostics.
- Update downstream exhaustive switches immediately after changing the union.
- Keep `PROGRAM` as the root node expected by `typecheck`.

## Validation Examples

Check at least one valid example and one malformed example through the CLI:

```bash
bun run src/index.ts main.ls
```

Malformed examples should produce a structured diagnostic, not a thrown stack trace.

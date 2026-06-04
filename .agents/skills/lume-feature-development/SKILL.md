---
name: lume-feature-development
description: End-to-end workflow for adding or changing Lume language features. Use when implementing new syntax, expressions, statements, types, compiler behavior, or tests in the lume project.
---

# Lume Feature Development

Use this skill first for language changes, then load narrower Lume skills only when their part of the pipeline is involved.

## Pipeline

Lume compiles in this order:

```text
source -> tokenize -> parse -> typecheck -> transpile -> JavaScript
```

Every stage returns `Result` from `@punpun-dev/ts-result`; keep stage errors structured and map them through `CompileError`.

## First Pass

1. Read the stage tests under `tests/` to understand the current executable language contract.
2. Find the smallest affected surface:
   - Tokens: `src/tokenizer/types/token-type.ts`, `src/tokenizer/constants/token-patterns.ts`
   - AST: `src/ast/types/node.ts`, `src/ast/types/type-annotation.ts`
   - Parser: `src/parser/lib/parse.ts`, `src/parser/constants/*`, `src/parser/types/parser-error.ts`
   - Typechecker: `src/typechecker/lib/typecheck.ts`, `src/typechecker/types/*`, `src/typechecker/constants/lume-types.ts`
   - Transpiler: `src/transpiler/lib/transpile.ts`, `src/transpiler/types/transpiler-error.ts`
   - Diagnostics: `src/diagnostics/lib/from-compile-error.ts`, `src/diagnostics/lib/render.ts`
   - CLI/compiler glue: `src/compiler/lib/compile.ts`, `src/index.ts`
3. Make changes stage-by-stage in pipeline order. Do not skip downstream exhaustiveness checks after adding an AST node.
4. Update or add tests when the language surface changes.

## Design Rules

- Prefer a tiny language model over a JavaScript-shaped one. Add only syntax and types the feature needs.
- Preserve source positions and lengths for anything that can receive a diagnostic underline.
- Keep parser behavior deterministic: consume explicit delimiters, return `ParserError`, and avoid throwing for user input.
- Keep typechecker behavior explicit: unknown names, unsupported types, and invalid operations should become `TypecheckerError`.
- Keep emitted JavaScript boring and parenthesized enough to preserve Lume precedence.
- When adding an error variant, map it to a user-facing diagnostic in `diagnosticFromCompileError`.

## Validation

Run at least:

```bash
bun run src/index.ts main.ls
bun run lint
```

If the feature changes formatting or many files, run:

```bash
bun run check
```

Use small `.ls` examples to verify success and failure paths. Prefer examples that exercise tokenizer, parser, typechecker, transpiler, and diagnostics together.

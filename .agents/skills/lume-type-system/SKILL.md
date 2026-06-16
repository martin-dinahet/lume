---
name: lume-type-system
description: Lume typechecker and semantic-analysis workflow. Use when adding types, type annotations, expression typing, scope rules, assignment compatibility, operator semantics, or typechecker errors.
---

# Lume Type System

Use this skill when a feature changes what programs are valid.

## Files

- Type constants: `src/typechecker/constants/lume-types.ts`
- Type shapes: `src/typechecker/types/lume-type.ts`
- Local binding shape: `src/typechecker/types/local-binding.ts`
- Typechecker errors: `src/typechecker/types/typechecker-error.ts`
- Main checker: `src/typechecker/lib/typecheck.ts`
- Diagnostics mapping: `src/diagnostics/lib/from-compile-error.ts`
- Tests: `tests/typechecker.test.ts`, `tests/compiler.test.ts`, `tests/diagnostics.test.ts`

## Current Model

- `PROGRAM` contains ordered statements.
- Local bindings are stored in a `Map<string, LocalBinding>`.
- Variables can reference earlier assignments only.
- Duplicate local names are errors.
- Public type names are currently lowercase short identifiers like `num` and `str`.
- Binary expressions currently require `num` operands and produce `num`.

## Workflow

1. Add or update the internal `LumeType` shape only if the existing `kind` model cannot express the feature.
2. Add public type names to `LUME_TYPES` when annotations should accept them.
3. Extend `checkExpression` or statement checking with explicit semantics.
4. Use `assertAssignable` for annotation compatibility when possible.
5. Return structured `TypecheckerError` variants with positions and lengths.
6. Map new errors in `diagnosticFromCompileError`, including helpful notes when a previous declaration or related span exists.

## Good Diagnostics

- Unknown names point at the reference.
- Unknown types point at the annotation name.
- Type mismatches point at the expression or annotation that makes the program invalid.
- Duplicates point at the new declaration and note the previous one.

## Validation Examples

For each semantic change, run examples that prove:

- A valid program compiles.
- An invalid program fails in the typechecker stage.
- The diagnostic underline points at the relevant source span.

Use the CLI:

```bash
bun run src/index.ts main.ls
```

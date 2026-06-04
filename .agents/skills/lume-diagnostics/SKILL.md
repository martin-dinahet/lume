---
name: lume-diagnostics
description: Lume diagnostic and compiler-error workflow. Use when adding or changing tokenizer, parser, typechecker, transpiler, file, or CLI errors and their rendered user-facing messages.
---

# Lume Diagnostics

Use this skill whenever a user-facing compile error changes.

## Files

- Error union: `src/compiler/types/compile-error.ts`
- Stage error types:
  - `src/tokenizer/types/tokenizer-error.ts`
  - `src/parser/types/parser-error.ts`
  - `src/typechecker/types/typechecker-error.ts`
  - `src/transpiler/types/transpiler-error.ts`
  - `src/compiler/types/file-error.ts`
  - `src/compiler/types/cli-error.ts`
- Error to diagnostic: `src/diagnostics/lib/from-compile-error.ts`
- Rendering: `src/diagnostics/lib/render.ts`
- Formatting entry point: `src/diagnostics/lib/format-compile-error.ts`

## Diagnostic Shape

Diagnostics are generic and user-facing:

```ts
type Diagnostic = {
  severity: "error";
  message: string;
  primary?: DiagnosticSpan;
  notes?: DiagnosticSpan[];
  help?: string[];
};
```

Use structured stage errors internally, then convert them in `diagnosticFromCompileError`.

## Rules

- Do not put presentation text in parser/typechecker/transpiler errors; keep those errors structured.
- Every new stage error variant should have a diagnostic mapping.
- Prefer concise messages: what failed, expected/got when useful, and one focused help line.
- Use `primary` for the exact offending source span.
- Use `notes` for secondary locations such as the previous duplicate declaration.
- Add `help` only when it tells the user a concrete edit.
- Update `readableToken` when adding token kinds that can appear in parser errors.

## Rendering Checks

Run failing `.ls` samples through the CLI and inspect:

- Message is readable without knowing internal token names.
- The underline starts at the correct column and has a useful width.
- EOF diagnostics do not point far past the source.
- Notes and help appear only when they clarify the fix.

Command:

```bash
bun run src/index.ts main.ls
```

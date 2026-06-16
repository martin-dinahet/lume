---
name: lume-verification
description: Lume validation workflow. Use when finishing language changes, checking CLI behavior, or ensuring tests match compiler behavior.
---

# Lume Verification

Use this skill before finishing any language feature.

## Validation Workflow

1. Create or edit a tiny `.ls` sample, usually `main.ls`, that exercises the feature.
2. Run:

```bash
bun run src/index.ts main.ls
```

3. For failure behavior, temporarily use an invalid sample and inspect the rendered diagnostic.
4. Run:

```bash
bun run lint
```

5. If formatting or broad TypeScript surfaces changed, run:

```bash
bun run check
```

## What To Verify

- Tokenizer accepts intended input and rejects malformed input cleanly.
- Parser preserves precedence, associativity, and delimiters.
- Typechecker accepts valid programs and rejects invalid ones at the right span.
- Transpiler preserves Lume semantics in emitted JavaScript.
- Diagnostics do not expose internal token names unless intentionally formatted.
- Representative test examples compile to the JavaScript they claim.

## No Test Suite Yet

This repo uses Bun tests. Add or update tests with every language behavior change, and mention the exact test commands used in the final response.

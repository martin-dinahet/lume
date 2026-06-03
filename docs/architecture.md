# LiteScript Architecture

LiteScript is a deliberately small compiler pipeline:

```text
source
  -> tokenize(source)
  -> parse(tokens)
  -> typecheck(ast)
  -> transpile(ast)
  -> JavaScript source
```

Each stage returns a `Result`, so compiler failures stay attached to the stage that produced them.

## Source Shape

The remaining language is:

- variable assignment statements without type annotations
- numeric expressions
- binary operations on numbers

Example:

```lite
let total = 1 + 2 * 3;
let doubled = total * 2;
```

## AST

The shared AST is:

```ts
type Node =
  | { type: "PROGRAM"; body: Node[] }
  | { type: "VARIABLE_DECLARATION"; name: string; namePosition: number; nameLength: number; value: Node }
  | { type: "BINARY_EXPRESSION"; left: Node; operator: string; right: Node }
  | { type: "IDENTIFIER"; name: string; position: number; length: number }
  | { type: "NUMBER_LITERAL"; value: number; position: number; length: number };
```

## Stages

The tokenizer recognizes `let`, identifiers, number literals, assignment, semicolons, parentheses, and numeric operators.

The parser accepts a program as a list of `let` assignments. Expressions are parsed with numeric operator precedence, with exponentiation right-associative.

The typechecker tracks assigned names and ensures identifiers refer to previous assignments. Since the language only has numbers, every successful expression has the `Number` type.

The transpiler emits JavaScript `let` declarations and parenthesized binary expressions.

## Diagnostics

Compiler failures are mapped into a generic `Diagnostic` shape before rendering:

```ts
type Diagnostic = {
  severity: "error";
  message: string;
  primary?: DiagnosticSpan;
  notes?: DiagnosticSpan[];
  help?: string[];
};
```

The CLI renders diagnostics as source snippets:

```text
error: cannot find `missing` in this scope
 --> main.ls:1:13
  |
1 | let value = missing + 1;
  |             ^^^^^^^
```

Tokenizer, parser, and typechecker errors carry source positions. The `src/diagnostics` module translates structured compiler errors into diagnostics and renders the source line, underline, notes, and help text. Its public API lives in `src/diagnostics/index.ts`, implementations live under `lib/`, and shared shapes live under `types/`.

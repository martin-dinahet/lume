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

- variable assignment statements
- optional `num` and `str` type annotations on assignments
- numeric expressions
- string literals
- binary operations on numbers

Example:

```lite
let total = 1 + 2 * 3;
let doubled: num = total * 2;
let label: str = "total";
```

## AST

The shared AST is:

```ts
type Node =
  | { type: "PROGRAM"; body: Node[] }
  | {
      type: "VARIABLE_DECLARATION";
      name: string;
      namePosition: number;
      nameLength: number;
      annotation?: TypeAnnotation;
      value: Node;
    }
  | { type: "BINARY_EXPRESSION"; left: Node; operator: string; right: Node }
  | { type: "IDENTIFIER"; name: string; position: number; length: number }
  | { type: "NUMBER_LITERAL"; value: number; position: number; length: number }
  | { type: "STRING_LITERAL"; value: string; position: number; length: number };

type TypeAnnotation = {
  name: string;
  position: number;
  length: number;
};
```

## Stages

The tokenizer recognizes `let`, identifiers, number literals, string literals, annotations, assignment, semicolons, parentheses, and numeric operators.

The parser accepts a program as a list of `let` assignments with optional annotations. Expressions are parsed with numeric operator precedence, with exponentiation right-associative.

The typechecker tracks assigned names as typed local bindings and ensures identifiers refer to previous assignments. Source annotations are resolved to internal compiler types. Binary operators currently require `num` operands and produce `num`.

The transpiler emits JavaScript `let` declarations and parenthesized binary expressions. Type annotations are erased.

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

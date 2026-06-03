# LiteScript Language Reference

LiteScript currently supports one statement form:

```lite
let name = expression;
let name: num = expression;
```

Type annotations are optional. The only supported type is currently `num`, and every successful expression has type `num`.

Public type names are lowercase 3-character identifiers. `num` is the first supported type.

## Expressions

Expressions support:

- number literals
- references to earlier assignments
- parenthesized expressions
- numeric binary operators: `+`, `-`, `*`, `/`, `%`, `**`

```lite
let width = 10;
let height: num = 4;
let area = width * height;
let scaled = (area + 2) ** 2;
```

## Compilation

The compiler pipeline is:

```text
source -> tokenize -> parse -> typecheck -> transpile -> JavaScript
```

The example above compiles to:

```js
let width = 10;
let height = 4;
let area = (width * height);
let scaled = ((area + 2) ** 2);
```

Type annotations are compile-time only and are erased from the emitted JavaScript.

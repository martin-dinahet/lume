# LiteScript Language Reference

LiteScript currently supports one statement form:

```lite
let name = expression;
let name: num = expression;
let name: str = expression;
```

Type annotations are optional. The supported types are currently `num` and `str`.

Public type names are lowercase 3-character identifiers.

## Expressions

Expressions support:

- number literals
- string literals
- references to earlier assignments
- parenthesized expressions
- numeric binary operators: `+`, `-`, `*`, `/`, `%`, `**`

```lite
let width = 10;
let height: num = 4;
let area = width * height;
let scaled = (area + 2) ** 2;
let label: str = "area";
```

Binary operators are currently numeric only. `str` values can be assigned and referenced, but string methods and string operators are not part of the language yet.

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
let label = "area";
```

Type annotations are compile-time only and are erased from the emitted JavaScript.

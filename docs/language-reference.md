# LiteScript Language Reference

LiteScript currently supports one statement form:

```lite
let name = expression;
```

Assignments do not include type annotations. Every value is a number.

## Expressions

Expressions support:

- number literals
- references to earlier assignments
- parenthesized expressions
- numeric binary operators: `+`, `-`, `*`, `/`, `%`, `**`

```lite
let width = 10;
let height = 4;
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

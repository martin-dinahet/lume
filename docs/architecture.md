# LiteScript Under The Hood

LiteScript is currently a small typed language that compiles to JavaScript. The implementation is organized as a sequence of compiler passes. Each pass is a function that takes one representation of the program and returns a `Result`, so every failure is explicit and staged.

```text
source file
  -> tokenize(source)
  -> parse(tokens)
  -> typecheck(ast)
  -> transpile(ast)
  -> JavaScript source
```

The CLI entrypoint is `src/index.ts`. It reads the input file, runs the compiler pipeline, prints generated JavaScript on success, and prints a JSON error on failure.

## Project Layout

The codebase is split into feature folders:

```text
src/
  ast/          shared AST and type-reference model
  compiler/     CLI/file/compile error types
  tokenizer/    source text -> tokens
  parser/       tokens -> AST
  typechecker/  AST validation and type rules
  stdlib/       built-in namespaces, functions, traits, runtime snippets
  transpiler/   AST -> JavaScript
```

Each feature exposes its public surface through an `index.ts`. Internal code lives under `lib/`, feature-specific types under `types/`, and constants under `constants/`.

## Error Flow

The compiler uses `@punpun-dev/ts-result` throughout. Each stage returns a `Result<Success, Error>`, and `src/index.ts` maps those errors into a staged `CompileError`.

Example staged error:

```json
{
  "stage": "typechecker",
  "error": {
    "type": "MISSING_MAIN_FUNCTION"
  }
}
```

This makes it clear whether a failure came from tokenization, parsing, typechecking, transpilation, file IO, or CLI argument handling.

## Tokenizer

The tokenizer lives in `src/tokenizer`.

Public API:

```ts
tokenize(source: string): Result<Token[], TokenizerError>
```

The tokenizer scans source text from left to right. Whitespace is skipped. The next token is found by trying `TOKEN_PATTERNS` in order. Ordering matters: longer or more specific tokens must appear before shorter overlapping tokens. For example, `->` must be checked before `-`, and `==` before `=`.

Tokens contain:

```ts
type Token = {
  type: TokenType;
  value: string;
  position: number;
};
```

The tokenizer does not understand syntax. It only recognizes categories such as identifiers, literals, keywords, delimiters, operators, and punctuation.

## Parser

The parser lives in `src/parser`.

Public API:

```ts
parse(tokens: Token[]): Result<Node, ParserError>
```

The parser is a recursive-descent parser. It keeps a local cursor over the token array and builds an AST from the grammar currently supported by LiteScript.

The root AST node is always:

```ts
{ type: "PROGRAM", body: Node[] }
```

The parser currently supports:

- function declarations
- typed function parameters
- typed function return annotations
- return statements
- expression statements
- function calls
- identifiers
- number literals
- string literals
- parenthesized expressions
- simple left-associative binary expressions

Function declarations look like:

```lite
fn greet(name: String) -> Void {
  print(name);
}
```

Type references are parsed into structured AST values, not plain strings. Primitive types parse as:

```ts
{ type: "PRIMITIVE_TYPE", name: "String" }
```

Generic `Result` types parse as:

```ts
{
  type: "GENERIC_TYPE",
  name: "Result",
  args: [
    { type: "PRIMITIVE_TYPE", name: "Void" },
    { type: "PRIMITIVE_TYPE", name: "PrintError" }
  ]
}
```

The parser does not decide whether a type is valid. For example, it can parse `MissingType`; the typechecker rejects it later.

## AST And Types

The shared AST model lives in `src/ast`.

The current AST is syntax-oriented. It represents what was parsed, not a fully lowered or typed intermediate representation.

Important node shapes:

```ts
type Node =
  | { type: "PROGRAM"; body: Node[] }
  | { type: "FN_DECLARATION"; name: string; params: FnParam[]; returnType: TypeReference; body: Node[] }
  | { type: "RETURN_STATEMENT"; value: Node }
  | { type: "EXPRESSION_STATEMENT"; value: Node }
  | { type: "CALL_EXPRESSION"; callee: string; args: Node[] }
  | { type: "BINARY_EXPRESSION"; left: Node; operator: string; right: Node }
  | { type: "IDENTIFIER"; name: string }
  | { type: "NUMBER_LITERAL"; value: number }
  | { type: "STRING_LITERAL"; value: string };
```

Types are represented by `TypeReference`.

Primitive type names:

- `String`
- `Number`
- `Boolean`
- `Void`
- `PrintError`

Generic type names:

- `Result<T, E>`

Important helpers:

- `isKnownType(typeReference)`
- `isTypeEqual(left, right)`
- `isTypeAssignable(expected, actual)`
- `isVoidType(typeReference)`
- `formatType(typeReference)`

`Any` is intentionally not part of the type system.

## Standard Library Model

The standard library lives in `src/stdlib`.

The stdlib is currently injected automatically. User code can call prelude functions such as `print(...)` without an explicit import. Future `use` statements can make this explicit.

Namespaces:

```text
LiteScript
LiteScript.Std
```

The `print` function is registered internally as:

```text
LiteScript.Std.print
```

But it is currently callable as:

```lite
print("hello");
```

Stdlib functions contain metadata:

```ts
type StdlibFunction = {
  namespace: string;
  name: string;
  qualifiedName: string;
  params: StdlibFunctionParam[];
  returnType: TypeReference;
  nativeName: string;
  runtimeSource: string;
};
```

`nativeName` is the emitted JavaScript helper name. For `print`, the helper is `__ls_std_print`.

## Traits

LiteScript has the beginning of an internal trait system.

The first trait is:

```text
LiteScript.Std.Display
```

`Display` means a value can be displayed by standard output functions.

Current implementations:

- `String` implements `Display`
- `Number` implements `Display`
- `Boolean` implements `Display`

`Result<Void, PrintError>` does not implement `Display`, so this is rejected:

```lite
fn fallible() -> Result<Void, PrintError> {
  return print("x");
}

fn main() -> Void {
  print(fallible());
}
```

The checker reports that `print` expected `LiteScript.Std.Display`, but got `Result<Void, PrintError>`.

Traits are represented as metadata for now. There is no user-facing `trait` or `impl` syntax yet.

## Typechecker

The typechecker lives in `src/typechecker`.

Public API:

```ts
typecheck(ast: Node): Result<Node, TypecheckerError>
```

The typechecker builds an in-memory function table from:

1. stdlib functions
2. user-defined functions

It then validates the program.

Current top-level rules:

- top-level executable statements are rejected
- top-level declarations must be functions
- a user-defined `main` function must exist
- `main` must take no parameters
- `main` must return `Void`

Function validation:

- duplicate function names are rejected
- names reserved for native helpers are rejected
- unknown return types are rejected
- duplicate parameter names are rejected
- `Void` parameters are rejected
- unknown parameter types are rejected

Expression validation:

- number literals have type `Number`
- string literals have type `String`
- identifiers resolve through local function parameters
- calls are checked against function signatures
- binary expressions are checked by operator family

Call validation supports normal parameters and variadic parameters. `print` uses a variadic trait-constrained parameter:

```ts
{
  name: "values",
  trait: DISPLAY_TRAIT,
  variadic: true,
  minCount: 1
}
```

So each argument must implement `LiteScript.Std.Display`, and at least one argument is required.

## Operators

Operators are currently simple and hardcoded in the typechecker.

Number operators:

```text
- * / % ** & | ^ << >>
```

These require `Number` on both sides and produce `Number`.

String and number addition:

```text
String + String -> String
Number + Number -> Number
```

Comparison operators:

```text
== != < > <= >=
```

These require both sides to have the same type and produce `Boolean`.

Boolean operators:

```text
&& ||
```

These require `Boolean` on both sides and produce `Boolean`.

Operator handling may later move to traits, such as `Add`, `Equal`, and `Order`.

## Transpiler

The transpiler lives in `src/transpiler`.

Public API:

```ts
transpile(ast: Node): Result<string, TranspilerError>
```

The transpiler emits JavaScript source. It assumes the AST has already passed typechecking.

Program output is emitted in this order:

1. Result runtime helpers
2. stdlib native runtime helpers
3. user functions
4. `main();`

Example emitted runtime:

```js
function __ls_ok(value) {
  return { ok: true, value };
}

function __ls_err(error) {
  return { ok: false, error };
}

function __ls_std_print(...values) {
  console.log(...values);
  return __ls_ok(undefined);
}
```

Calls to stdlib functions are lowered through their native helper names. For example:

```lite
print("hello", 123);
```

becomes:

```js
__ls_std_print("hello", 123);
```

## Entrypoint

LiteScript programs run like Rust or C: only `main` starts execution.

This is valid:

```lite
fn main() -> Void {
  print("hello");
}
```

This is rejected because it is top-level executable code:

```lite
print("hello");

fn main() -> Void {
}
```

The generated JavaScript appends:

```js
main();
```

## Current Limitations

LiteScript is still small. Notable missing features:

- variable declarations
- user-defined types
- user-defined traits
- user-defined trait implementations
- modules and `use`
- booleans as source literals
- comments
- robust binary operator precedence
- typed intermediate representation after typechecking
- JavaScript source maps

These are natural next steps. The current architecture is intentionally shaped so those features can be added without turning the compiler into soup.

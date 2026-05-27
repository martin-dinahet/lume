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

- struct declarations
- enum declarations
- inherent `impl` blocks
- marker `impl` declarations for standard traits
- function declarations
- fallible function signatures
- typed function parameters
- typed function return annotations
- return statements
- variable declarations
- if statements
- option match statements
- option match expressions
- enum match statements
- enum match expressions
- expression statements
- function calls
- static calls with `Type::method()`
- enum variant construction with `Type::Variant`
- method calls
- field access
- struct literals
- postfix error propagation with `?`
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

Fallible functions add an error type after `?`:

```lite
fn load() -> String ? LoadError {
  return Err(LoadError { message: "missing" });
}
```

Optional functions use a bare `?` after the value type:

```lite
fn maybe_load() -> String ? {
  return Some("loaded");
}
```

Struct declarations introduce nominal user types:

```lite
struct LoadError {
  message: String
}

impl Error for LoadError {}
```

Enums introduce nominal tagged types:

```lite
enum TokenKind {
  StringLiteral(String)
  Plus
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
  | { type: "FN_DECLARATION"; name: string; params: FnParam[]; returnType: TypeReference; errorType?: TypeReference; body: Node[] }
  | { type: "STRUCT_DECLARATION"; name: string; fields: StructField[] }
  | { type: "IMPL_DECLARATION"; traitName: string; targetType: TypeReference }
  | { type: "RETURN_STATEMENT"; value: Node }
  | { type: "VARIABLE_DECLARATION"; kind: "let" | "const"; name: string; value: Node }
  | { type: "IF_STATEMENT"; condition: Node; thenBody: Node[]; elseBody?: Node[] }
  | { type: "MATCH_STATEMENT"; value: Node; arms: MatchArm[] }
  | { type: "EXPRESSION_STATEMENT"; value: Node }
  | { type: "CALL_EXPRESSION"; callee: string; args: Node[] }
  | { type: "METHOD_CALL_EXPRESSION"; receiver: Node; method: string; args: Node[] }
  | { type: "FIELD_ACCESS_EXPRESSION"; receiver: Node; field: string }
  | { type: "STRUCT_LITERAL"; name: string; fields: StructLiteralField[] }
  | { type: "MATCH_EXPRESSION"; value: Node; arms: MatchExpressionArm[] }
  | { type: "PROPAGATE_EXPRESSION"; value: Node }
  | { type: "BINARY_EXPRESSION"; left: Node; operator: string; right: Node }
  | { type: "IDENTIFIER"; name: string }
  | { type: "OK_LITERAL"; value: Node }
  | { type: "ERR_LITERAL"; value: Node }
  | { type: "SOME_LITERAL"; value: Node }
  | { type: "NONE_LITERAL" }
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

User struct names are represented as named type references. They are checked against declarations collected by the typechecker.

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

Stdlib methods are represented separately from functions. A method has a receiver type or generic receiver name, a method name, parameters, a return type, a native helper, and a runtime source snippet.

Current inherent methods:

- `String.length() -> Number`
- `String.is_empty() -> Boolean`
- `Result<T, E>.is_ok() -> Boolean`
- `Result<T, E>.is_err() -> Boolean`
- `Result<T, E>.unwrap() -> T`
- `Result<T, E>.unwrap_or(fallback: T) -> T`
- `Option<T>.is_some() -> Boolean`
- `Option<T>.is_none() -> Boolean`
- `Option<T>.unwrap() -> T`
- `Option<T>.unwrap_or(fallback: T) -> T`

Method calls lower to helper functions with the receiver as the first JavaScript argument:

```lite
"hello".length()
```

becomes:

```js
__ls_string_length("hello")
```

## Traits

LiteScript has the beginning of a trait system.

The first standard traits are:

```text
LiteScript.Std.Display
LiteScript.Std.Error
```

`Display` means a value can be displayed by standard output functions.
`Error` marks a type as usable in a fallible return signature.

Current implementations:

- `String` implements `Display`
- `Number` implements `Display`
- `Boolean` implements `Display`
- `Option<T>` implements `Display` when `T` implements `Display`
- `Result<T, E>` implements `Display` when both `T` and `E` implement `Display`
- `PrintError` implements `Error`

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

User-defined traits are not available yet. User code can currently write marker impls for the standard `Error` trait:

```lite
impl Error for MathError {}
```

## Typechecker

The typechecker lives in `src/typechecker`.

Public API:

```ts
typecheck(ast: Node): Result<Node, TypecheckerError>
```

The typechecker builds in-memory registries for structs, enums, trait implementations, functions, and inherent methods. The function table is built from:

1. stdlib functions
2. user-defined functions

It then validates the program.

Current top-level rules:

- top-level executable statements are rejected
- top-level declarations must be functions, structs, enums, or impls
- a user-defined `main` function must exist
- `main` must take no parameters
- `main` must return `Void`
- `main` must not be fallible

Variable validation:

- `let` and `const` declarations infer their type from the initializer
- local names cannot duplicate parameters or earlier locals in the same scope
- branch-local declarations do not leak out of `if` or `match` arms

Struct validation:

- duplicate struct names are rejected
- duplicate field names are rejected
- field types must be known and cannot be `Void`
- struct literals must provide exactly the declared fields
- field values must match their declared types

Enum validation:

- duplicate enum names are rejected
- duplicate variant names within an enum are rejected
- variant payload types must be known and cannot be `Void`
- enum construction must use `Type::Variant`
- enum matches must cover every variant exactly once

Impl validation:

- inherent impl targets must be known struct or enum types
- instance methods require `self` as the first parameter
- static methods must not declare `self`
- duplicate method names per target type are rejected

Fallible function validation:

- `fn name() -> T ? E` exposes `Result<T, E>` to callers
- `E` must implement `LiteScript.Std.Error`
- `Ok(value)` wraps `value` in `__ls_ok`
- `Err(error)` wraps `error` in `__ls_err`
- `expr?` is only valid inside fallible functions
- `expr?` requires `expr` to have type `Result<T, E>` with the current function's error type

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
- field access is checked against struct fields
- method calls are checked against inherent and stdlib methods
- static calls are checked against inherent static methods or enum variants
- `?` propagation is checked against the current fallible function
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

Method validation first typechecks the receiver, then looks up an inherent method for named receiver types, then stdlib methods. For generic receivers such as `Result<T, E>`, stdlib lookup matches the generic type name.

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
2. option runtime helpers
3. display runtime helpers
4. stdlib native runtime helpers
5. user functions and impl method helpers
6. `main();`

Struct, enum, and marker impl declarations do not emit JavaScript. Struct literals emit plain objects with a `__type` tag:

```js
{ __type: "MathError", message: "division failed" }
```

Enum variants emit tagged objects:

```js
{ __type: "TokenKind", __variant: "StringLiteral", value: "hello" }
```

Impl methods emit helper functions. Instance methods receive `self` as the first helper argument; static methods do not receive a receiver.

Fallible returns lower to result helpers:

```lite
return Err(MathError { message: "division failed" });
```

inside `fn divide() -> Number ? MathError` becomes:

```js
return __ls_err({ __type: "MathError", message: "division failed" });
```

Propagation lowers to a temporary and an early return:

```js
const __ls_try_1 = divide(a, b);
if (__ls_try_1.is_err()) return __ls_try_1;
```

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

function __ls_string_length(value) {
  return value.length;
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

- reassignment
- user-defined traits
- trait methods in user impls
- modules and `use`
- booleans as source literals
- comments
- robust binary operator precedence
- typed intermediate representation after typechecking
- JavaScript source maps

These are natural next steps. The current architecture is intentionally shaped so those features can be added without turning the compiler into soup.

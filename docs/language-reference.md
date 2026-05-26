# LiteScript User Documentation And Reference

LiteScript is a small typed language that transpiles to JavaScript. It currently focuses on functions, explicit types, a `main` entrypoint, a small standard library, and a simple trait-backed `print`.

## Running A Program

Use Bun to run the compiler:

```sh
bun run src/index.ts path/to/program.ls
```

The compiler prints generated JavaScript to stdout.

Example:

```lite
fn main() -> Void {
  print("Hello, LiteScript!", 123);
}
```

Output JavaScript includes runtime helpers, the compiled `main`, and a call to `main()`.

## Program Entrypoint

Every program must define:

```lite
fn main() -> Void {
}
```

Rules:

- `main` must exist.
- `main` must take no parameters.
- `main` must return `Void`.
- Only `main` runs automatically.
- Top-level executable statements are not allowed.

Valid:

```lite
fn helper() -> Void {
  print("from helper");
}

fn main() -> Void {
  helper();
}
```

Invalid:

```lite
print("top-level code is not allowed");

fn main() -> Void {
}
```

## Functions

Functions use `fn`, typed parameters, an explicit return type, and a block body.

```lite
fn greet(name: String) -> Void {
  print("Hello", name);
}

fn main() -> Void {
  greet("Ada");
}
```

Multiple parameters are comma-separated:

```lite
fn add(left: Number, right: Number) -> Number {
  return left + right;
}

fn main() -> Void {
  print(add(1, 2));
}
```

Function parameter names must be unique:

```lite
fn bad(value: String, value: Number) -> Void {
}
```

That is rejected.

## Return Statements

Use `return` to return a value from a function.

```lite
fn message() -> String {
  return "hello";
}
```

The returned expression must match the function return type.

Invalid:

```lite
fn bad() -> Number {
  return "not a number";
}
```

Functions returning `Void` do not need a return statement.

```lite
fn log() -> Void {
  print("done");
}
```

## Types

Type names are capitalized.

Current built-in types:

- `String`
- `Number`
- `Boolean`
- `Void`
- `PrintError`
- `Result<T, E>`

Lowercase type names are invalid:

```lite
fn main() -> void {
}
```

Use:

```lite
fn main() -> Void {
}
```

## Number

LiteScript currently has one numeric type:

```lite
Number
```

Number literals:

```lite
123
3.14
```

Examples:

```lite
fn double(value: Number) -> Number {
  return value * 2;
}

fn main() -> Void {
  print(double(21));
}
```

## String

Strings use double quotes:

```lite
"hello"
```

Example:

```lite
fn main() -> Void {
  print("hello");
}
```

String concatenation currently works only with two strings:

```lite
fn greeting(name: String) -> String {
  return "Hello, " + name;
}
```

This is invalid:

```lite
fn bad() -> String {
  return "count: " + 1;
}
```

## Boolean

`Boolean` exists as a type and as the result of comparisons.

```lite
fn is_same(left: Number, right: Number) -> Boolean {
  return left == right;
}
```

Source-level boolean literals such as `true` and `false` are not implemented yet.

## Void

`Void` means a function does not return a meaningful value.

```lite
fn say_hi() -> Void {
  print("hi");
}
```

`Void` cannot be used as a parameter type.

Invalid:

```lite
fn bad(value: Void) -> Void {
}
```

## Result

LiteScript has a built-in generic result type:

```lite
Result<T, E>
```

The standard `print` function currently returns:

```lite
Result<Void, PrintError>
```

Example:

```lite
fn log_message() -> Result<Void, PrintError> {
  return print("hello");
}

fn main() -> Void {
  print("program started");
}
```

`Result` values exist in the type system and runtime, but user-facing `Ok`, `Err`, pattern matching, and result helpers are not implemented yet.

## Traits

LiteScript has an internal trait system. Traits are not user-definable yet, but the standard library already uses one:

```text
LiteScript.Std.Display
```

A type implements `Display` if it can be printed by standard output functions.

Current `Display` implementations:

- `String`
- `Number`
- `Boolean`

The standard `print` function accepts one or more values that implement `Display`.

Valid:

```lite
fn main() -> Void {
  print("hello", 123);
}
```

Invalid:

```lite
fn fallible() -> Result<Void, PrintError> {
  return print("x");
}

fn main() -> Void {
  print(fallible());
}
```

`Result<Void, PrintError>` does not implement `Display`, so it cannot be printed.

## Standard Library

The standard library is automatically included for now.

Internal namespace:

```text
LiteScript.Std
```

### `print`

Temporary user-facing name:

```lite
print(...values: Display) -> Result<Void, PrintError>
```

Rules:

- accepts one or more arguments
- every argument must implement `LiteScript.Std.Display`
- returns `Result<Void, PrintError>`

Examples:

```lite
fn main() -> Void {
  print("hello");
  print("answer", 42);
}
```

Invalid because `print` needs at least one argument:

```lite
fn main() -> Void {
  print();
}
```

## Expressions

LiteScript currently supports:

- string literals
- number literals
- identifiers
- function calls
- parenthesized expressions
- binary expressions

Examples:

```lite
fn add(left: Number, right: Number) -> Number {
  return left + right;
}

fn main() -> Void {
  print((1 + 2) * 3);
}
```

## Operators

### Number Operators

These require `Number` on both sides and return `Number`:

```text
- * / % ** & | ^ << >>
```

`+` also works for two numbers:

```lite
fn add(left: Number, right: Number) -> Number {
  return left + right;
}
```

### String Addition

`+` works for two strings:

```lite
fn join(left: String, right: String) -> String {
  return left + right;
}
```

### Comparison Operators

These require both sides to have the same type and return `Boolean`:

```text
== != < > <= >=
```

Example:

```lite
fn same(left: String, right: String) -> Boolean {
  return left == right;
}
```

### Boolean Operators

These require `Boolean` on both sides and return `Boolean`:

```text
&& ||
```

Boolean literals are not available yet, so these are mostly useful with comparison results.

## Error Examples

### Unknown Type

```lite
fn main() -> Missing {
}
```

Error:

```json
{"stage":"typechecker","error":{"type":"UNSUPPORTED_RETURN_TYPE","functionName":"main","returnType":"Missing"}}
```

### Invalid Main

```lite
fn main(name: String) -> Void {
}
```

Error:

```json
{"stage":"typechecker","error":{"type":"INVALID_MAIN_SIGNATURE","reason":"main must not take parameters"}}
```

### Wrong Argument Type

```lite
fn needs_string(value: String) -> Void {
  print(value);
}

fn main() -> Void {
  needs_string(123);
}
```

Error:

```json
{"stage":"typechecker","error":{"type":"ARGUMENT_TYPE_MISMATCH","functionName":"needs_string","parameterName":"value","expected":"String","got":"Number"}}
```

## Complete Example

```lite
fn add(left: Number, right: Number) -> Number {
  return left + right;
}

fn greeting(name: String) -> String {
  return "Hello, " + name;
}

fn main() -> Void {
  print(greeting("Ada"), add(20, 22));
}
```

This compiles to JavaScript that includes LiteScript runtime helpers, standard library helpers, user functions, and a final call to `main();`.

## Current Limitations

The language is early. These features are not available yet:

- variables
- user-defined types
- user-defined traits
- `impl` blocks
- modules and `use`
- boolean literals
- comments
- arrays and objects
- methods
- async
- pattern matching
- source maps

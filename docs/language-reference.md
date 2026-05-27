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
- `Option<T>`

Programs can also declare nominal struct types:

```lite
struct MathError {
  message: String
}
```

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

Standard result syntax is available through fallible function declarations:

```lite
fn divide(left: Number, right: Number) -> Number ? MathError {
  return Err(MathError { message: "cannot divide" });
}
```

Callers see that function as returning `Result<Number, MathError>`.

Inside a fallible function:

- return `Ok(value)` for success
- return `Err(error)` for failure

Example:

```lite
struct MathError {
  message: String
}

impl Error for MathError {}

fn add(left: Number, right: Number) -> Number ? MathError {
  return Ok(left + right);
}

fn main() -> Void {
  print(add(1, 2).is_ok());
}
```

`Result` values exist in the type system and runtime. User-facing pattern matching is not implemented yet.

Current Result methods:

```lite
result.is_ok() -> Boolean
result.is_err() -> Boolean
result.unwrap() -> T
result.unwrap_or(fallback: T) -> T
```

Example:

```lite
fn log_message() -> Result<Void, PrintError> {
  return print("hello");
}

fn main() -> Void {
  print(log_message().is_ok());
}
```

### Propagation With `?`

Use postfix `?` inside a fallible function to unwrap a successful result or return the error early.

```lite
fn add_after_divide(left: Number, right: Number) -> Number ? MathError {
  return Ok(divide(left, right)? + 1);
}
```

The error type of the propagated result must match the current function's error type.

Invalid:

```lite
fn main() -> Void {
  print(divide(1, 2)?);
}
```

`main` is not fallible, so `?` is rejected there.

## Option

LiteScript has a built-in generic option type:

```lite
Option<T>
```

Optional function declarations use a bare `?` after the return type:

```lite
fn maybe_count(value: Number) -> Number ? {
  if value > 4 return Some(value);

  return None;
}
```

Callers see that function as returning `Option<Number>`.

Inside an optional function:

- return `Some(value)` for presence
- return `None` for absence

Example:

```lite
fn present() -> Number ? {
  return Some(42);
}

fn missing() -> Number ? {
  return None;
}

fn main() -> Void {
  print(present().is_some());
  print(missing().is_none());
}
```

`Void` means a function has no meaningful value. `None` means an optional value is absent.

Current Option methods:

```lite
option.is_some() -> Boolean
option.is_none() -> Boolean
option.unwrap() -> T
option.unwrap_or(fallback: T) -> T
```

Options are printable when their inner value is printable:

```lite
fn return_if_even(x: Number) -> Number ? {
  if x % 2 == 0 return Some(x);

  return None;
}

fn main() -> Void {
  print(return_if_even(3));
  print(return_if_even(4));
  print(return_if_even(3).unwrap_or(99));
}
```

This prints:

```text
None
Some(4)
99
```

## Structs

Structs define user-owned nominal types.

```lite
struct User {
  name: String
  age: Number
}
```

Create values with struct literals:

```lite
fn user() -> User {
  return User { name: "Ada", age: 36 };
}
```

Access fields with dot syntax:

```lite
fn user_name(value: User) -> String {
  return value.name;
}
```

Struct literal fields must exactly match the declaration. Missing fields, extra fields, duplicate fields, and wrong field types are rejected.

### Impl Blocks

Structs and enums can define inherent methods in `impl` blocks.

Static methods use `static fn` and are called with `Type::method(...)`:

```lite
impl User {
  static fn new(name: String, age: Number) -> User {
    return User { name: name, age: age };
  }
}
```

Instance methods use `self` as their first parameter and are called with dot syntax:

```lite
impl User {
  fn display_name(self) -> String {
    return self.name;
  }
}

fn main() -> Void {
  const user = User::new("Ada", 36);
  print(user.display_name());
}
```

`self` is only valid as the first parameter of an instance method. Static methods cannot declare `self`.

## Enums

Enums define nominal tagged values. Variants may be unit variants or contain one payload value:

```lite
enum TokenKind {
  StringLiteral(String)
  NumberLiteral(Number)
  Plus
  EOF
}
```

Construct enum values with namespace syntax:

```lite
const string = TokenKind::StringLiteral("hello");
const plus = TokenKind::Plus;
```

Match enum values with bare variant names scoped by the matched enum type. Enum matches must cover every variant exactly once:

```lite
match string {
  StringLiteral(value) => print(value),
  NumberLiteral(value) => print(value),
  Plus => print("+"),
  EOF => print("end")
};
```

Match can also be used as an expression:

```lite
const score = match plus {
  StringLiteral(value) => value.length(),
  NumberLiteral(value) => value,
  Plus => 1,
  EOF => 0
};
```

## Traits

LiteScript has a small trait system. Traits are not user-definable yet, but the standard library already uses these:

```text
LiteScript.Std.Display
LiteScript.Std.Error
```

A type implements `Display` if it can be printed by standard output functions.
An error type implements `Error` if it can be used as the error half of a fallible function.

Current `Display` implementations:

- `String`
- `Number`
- `Boolean`
- `PrintError` implements `Error`

User structs can implement `Error` with a marker impl:

```lite
struct MathError {
  message: String
}

impl Error for MathError {}
```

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
- static calls with `Type::method()`
- enum variant construction with `Type::Variant`
- method calls
- field access
- struct literals
- match expressions
- parenthesized expressions
- binary expressions

## If Statements

If statements accept a Boolean condition. Branches can be blocks:

```lite
if value > 4 {
  return value;
}
```

Single-statement branches can be written inline:

```lite
if value > 4 return value;
```

## Variables

Variables are inferred from their initializer:

```lite
fn main() -> Void {
  let count = 3;
  const label = "ready";

  print(count);
  print(label);
}
```

`let` and `const` declarations are available, but reassignment is not implemented yet.

## Match Statements

Match statements can branch on `Option<T>` values. An option match must include one `None` arm and one binding arm for the present value:

```lite
match return_if_even(4) {
  value => {
    print(value);
  },
  None => {
    print("missing");
  }
}
```

Match can also be used as an expression:

```lite
fn main() -> Void {
  const value = match return_if_even(3) {
    number => number,
    None => 99
  };

  print(value);
}
```

Examples:

```lite
fn add(left: Number, right: Number) -> Number {
  return left + right;
}

fn main() -> Void {
  print((1 + 2) * 3);
}
```

## Methods

Methods use dot-call syntax:

```lite
receiver.method()
```

Methods are typechecked against the receiver type.

### String Methods

```lite
String.length() -> Number
String.is_empty() -> Boolean
```

Examples:

```lite
fn main() -> Void {
  print("hello".length());
  print("".is_empty());
}
```

Invalid:

```lite
fn main() -> Void {
  print(123.length());
}
```

`Number` does not have a `length` method.

### Result Methods

```lite
Result<T, E>.is_ok() -> Boolean
Result<T, E>.is_err() -> Boolean
Result<T, E>.unwrap() -> T
Result<T, E>.unwrap_or(fallback: T) -> T
```

Example:

```lite
fn main() -> Void {
  print(print("hello").is_ok());
}
```

### Option Methods

```lite
Option<T>.is_some() -> Boolean
Option<T>.is_none() -> Boolean
Option<T>.unwrap() -> T
Option<T>.unwrap_or(fallback: T) -> T
```

Example:

```lite
fn missing() -> Number ? {
  return None;
}

fn main() -> Void {
  print(missing().is_none());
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

- reassignment
- user-defined traits
- trait methods in user impls
- modules and `use`
- boolean literals
- comments
- arrays and objects
- async
- source maps

import { Option } from "@punpun-dev/ts-option";
import { Result } from "@punpun-dev/ts-result";
import { TOKEN_PATTERNS } from "../constants/token-patterns";
import type { Token } from "../types/token";
import type { TokenizerError } from "../types/tokenizer-error";

export class Tokenizer {
  private readonly tokens: Token[] = [];
  private position = 0;

  private constructor(private readonly input: string) {}

  static tokenize(input: string): Result<Token[], TokenizerError> {
    return new Tokenizer(input).tokenize();
  }

  private tokenize(): Result<Token[], TokenizerError> {
    while (!this.isAtEnd()) {
      this.skipWhitespace();
      if (this.isAtEnd()) break;

      const token = this.matchToken();
      if (token.isNone()) {
        return Result.failure({ type: "UNEXPECTED_CHARACTER", input: this.input, position: this.position });
      }

      const matched = this.unwrapOption(token);
      this.tokens.push(matched);
      this.position += matched.value.length;
    }

    return Result.success(this.tokens);
  }

  private isAtEnd(): boolean {
    return this.position >= this.input.length;
  }

  private skipWhitespace(): void {
    const whitespace = this.input.slice(this.position).match(/^\s+/);
    if (whitespace) this.position += whitespace[0].length;
  }

  private matchToken(): Option<Token> {
    const remaining = this.input.slice(this.position);

    for (const [type, pattern] of TOKEN_PATTERNS) {
      const match = remaining.match(pattern);
      if (match) return Option.some({ type, value: match[0], position: this.position });
    }

    return Option.none();
  }

  private unwrapOption<T>(option: Option<T>): T {
    if (option.isSome()) return option.value;

    throw new Error("Cannot unwrap an empty option.");
  }
}

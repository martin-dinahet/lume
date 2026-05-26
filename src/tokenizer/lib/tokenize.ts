import { err, ok, type Result } from "@punpun-dev/ts-result";
import { TOKEN_PATTERNS } from "../constants/token-patterns";
import type { Token } from "../types/token";
import type { TokenizerError } from "../types/tokenizer-error";

export function tokenize(input: string): Result<Token[], TokenizerError> {
  const tokens: Token[] = [];
  let position = 0;

  function isAtEnd(): boolean {
    return position >= input.length;
  }

  function skipWhitespace(): void {
    const whitespace = input.slice(position).match(/^\s+/);
    if (whitespace) position += whitespace[0].length;
  }

  function matchToken(): Token | null {
    const remaining = input.slice(position);

    for (const [type, pattern] of TOKEN_PATTERNS) {
      const match = remaining.match(pattern);
      if (match) return { type, value: match[0], position };
    }

    return null;
  }

  while (!isAtEnd()) {
    skipWhitespace();
    if (isAtEnd()) break;

    const token = matchToken();
    if (!token) return err({ type: "UNEXPECTED_CHARACTER", input, position });

    tokens.push(token);
    position += token.value.length;
  }

  return ok(tokens);
}

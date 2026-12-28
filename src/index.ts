import { trace, Exhausted, Unsupported } from "./matcher.js";
import type { Expected } from "./labels.js";
export type { Expected };
export type Result =
  | { matched: true }
  | {
      matched: false;
      explained: false;
      reason: "too-complex" | "unsupported" | "disagreement";
    }
  | {
      matched: false;
      explained: true;
      index: number;
      received: string | null;
      expected: Expected[];
      message: string;
    };

function unavailable(
  reason: "too-complex" | "unsupported" | "disagreement",
): Result {
  return { matched: false, explained: false, reason };
}
export function why(
  pattern: RegExp,
  input: string,
  options: { maxSteps?: number } = {},
): Result {
  const native = new RegExp(pattern.source, pattern.flags);
  native.lastIndex = pattern.lastIndex;
  if (native.test(input)) return { matched: true };
  const budget = options.maxSteps ?? 100000;
  if (!Number.isSafeInteger(budget) || budget < 1)
    return unavailable("too-complex");
  try {
    const result = trace(pattern, input, budget);
    if (result.matched) return unavailable("disagreement");
    const { index, expected, noProgress } = result;
    if (index < 0 || !expected.length) return unavailable("unsupported");
    const received =
      index >= input.length
        ? null
        : pattern.unicode
          ? String.fromCodePoint(input.codePointAt(index)!)
          : input[index];
    const labels = [
      ...new Set(
        expected.map(
          (e) =>
            e.label +
            (e.requirement ? " (required by " + e.requirement + ")" : ""),
        ),
      ),
    ];
    const message = noProgress
      ? "No part of the pattern matched anywhere in the input."
      : "expected " +
        labels.join(" or ") +
        ", got " +
        (received === null ? "end of text" : JSON.stringify(received));
    return {
      matched: false,
      explained: true,
      index,
      expected,
      received,
      message,
    };
  } catch (error) {
    if (error instanceof Exhausted || error instanceof RangeError)
      return unavailable("too-complex");
    if (error instanceof Unsupported || error instanceof SyntaxError)
      return unavailable("unsupported");
    throw error;
  }
}

export function format(result: Result, input: string): string {
  if (result.matched) return "Matched.";
  if (!result.explained)
    return "No explanation available (" + result.reason + ").";
  const { index, message } = result;
  if (message.startsWith("No part")) return message;
  const before = input
    .slice(0, index)
    .split(/[\r\n\u2028\u2029]/)
    .pop()!;
  const after = input.slice(index).split(/[\r\n\u2028\u2029]/, 1)[0];
  const left = Array.from(before),
    right = Array.from(after);
  const prefix = (left.length > 48 ? "…" : "") + left.slice(-48).join("");
  const suffix = right.slice(0, 40).join("") + (right.length > 40 ? "…" : "");
  return (
    prefix + suffix + "\n" + prefix.replace(/[^\t]/gu, " ") + "^ " + message
  );
}

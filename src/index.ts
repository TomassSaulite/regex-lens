import { trace, Exhausted, Unsupported } from "./matcher.js";
import { visible, quote, type Expected } from "./labels.js";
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
function explanation(items: Expected[], received: string | null) {
  const got = received === null ? "end of text" : quote(received);
  const [first] = items;
  if (items.length === 1 && first.requirement?.startsWith("(?!")) {
    // A precise failure identifies the forbidden atom inside the assertion.
    return visible(
      first.source !== first.requirement
        ? got + " is not allowed by " + first.requirement
        : "input matches a forbidden pattern here (" + first.requirement + ")",
    );
  }
  if (
    items.length === 1 &&
    first.requirement &&
    ["(?=.*" + first.source + ")", "(?=.*?" + first.source + ")"].includes(
      first.requirement,
    )
  ) {
    return visible(
      "missing " + first.label + " (required by " + first.requirement + ")",
    );
  }
  const labels = new Set(
    items.map(
      (e) =>
        e.label + (e.requirement ? " (required by " + e.requirement + ")" : ""),
    ),
  );
  return visible("expected " + [...labels].join(" or ") + ", got " + got);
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
    const message = noProgress
      ? pattern.global && pattern.lastIndex > 0
        ? "No part of the pattern matched from index " + index + " onward."
        : "No part of the pattern matched anywhere in the input."
      : explanation(expected, received);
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
  // Bound both slices before splitting, even on a multi-megabyte line.
  const before = input
    .slice(Math.max(0, index - 100), index)
    .split(/[\r\n\u2028\u2029]/)
    .pop()!;
  const after = input
    .slice(index, index + 84)
    .split(/[\r\n\u2028\u2029]/, 1)[0];
  const left = Array.from(before),
    right = Array.from(after);
  const prefix =
    (left.length > 48 ? "…" : "") + visible(left.slice(-48).join(""));
  const suffix =
    visible(right.slice(0, 40).join("")) + (right.length > 40 ? "…" : "");
  return (
    prefix + suffix + "\n" + prefix.replace(/[^\t]/gu, " ") + "^ " + message
  );
}

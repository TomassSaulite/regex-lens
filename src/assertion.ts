import { why, format } from "./index.js";
import { quote } from "./labels.js";

type Options = NonNullable<Parameters<typeof why>[2]>;
export interface RegexMatchers<R> {
  /** Assert a native RegExp match and show a caret on failure. */
  toMatchRegex(pattern: RegExp, options?: Options): R;
}

export function toMatchRegex(
  received: unknown,
  pattern: unknown,
  options?: Options,
) {
  if (typeof received !== "string")
    throw new TypeError("toMatchRegex expects a string as the received value.");
  // The RegExp source getter checks the native brand across test environments.
  if (!isRegExp(pattern))
    throw new TypeError("toMatchRegex expects a RegExp as its first argument.");
  const result = why(pattern, received, options);
  return {
    pass: result.matched,
    message: () => {
      if (result.matched) {
        const preview =
          received.length > 120 ? received.slice(0, 120) + "…" : received;
        return "Expected " + quote(preview) + " not to match " + pattern;
      }
      return (
        "Expected input to match " + pattern + "\n\n" + format(result, received)
      );
    },
  };
}

function isRegExp(value: unknown): value is RegExp {
  try {
    Object.getOwnPropertyDescriptor(RegExp.prototype, "source")!.get!.call(
      value,
    );
    return value !== RegExp.prototype;
  } catch {
    return false;
  }
}

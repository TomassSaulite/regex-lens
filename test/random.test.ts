import { test } from "vitest";
import { trace } from "../src/matcher.js";

// Compare the independent interpreter, never the public native-first wrapper.
test("25,000 reproducible native comparisons", () => {
  let seed = 0x5eed;
  function pick<T>(xs: T[]): T {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return xs[Math.floor((seed / 2 ** 32) * xs.length)];
  }
  function expression(depth: number): string {
    return Array.from({ length: pick([1, 2, 3]) }, () => {
      const leaf = pick([
        "a",
        "B",
        "😀",
        ".",
        "[a-z]",
        "[^0-9]",
        "\\d",
        "\\W",
        "\\s",
        "\\S",
        "\\w",
        "\\D",
        "[ab0]",
      ]);
      if (pick([false, false, false, true]))
        return pick(["^", "$", "\\b", "\\B"]);
      if (depth && pick([true, false, false])) {
        const inner = expression(depth - 1);
        if (pick([true, false])) return pick(["(?=", "(?!"]) + inner + ")";
        return (
          pick(["(", "(?:"]) +
          inner +
          "|" +
          expression(depth - 1) +
          ")" +
          pick(["", "?", "{1,2}", "*?"])
        );
      }
      return leaf + pick(["", "", "*", "+?", "??", "{0,2}", "{2}", "?"]);
    }).join("");
  }
  for (let i = 0; i < 25000; i++) {
    const source = expression(2);
    const re = new RegExp(
      source,
      ["i", "s", "m", "u", "g", "y"].filter(() => pick([true, false])).join(""),
    );
    const input = Array.from({ length: pick([0, 1, 2, 3, 5, 7]) }, () =>
      pick(["a", "B", "b", "0", " ", "\n", "字", "K", "!"]),
    ).join("");
    if (re.global || re.sticky) re.lastIndex = pick([0, 0, 1, 2]);

    if (
      re.unicode &&
      re.lastIndex > 0 &&
      input.codePointAt(re.lastIndex - 1)! > 65535
    )
      re.lastIndex--;
    const actual = trace(re, input, 10000000).matched;
    const detail = re + " @" + re.lastIndex + " " + JSON.stringify(input);
    if (actual !== re.test(input)) throw Error(detail);
  }
}, 30000);

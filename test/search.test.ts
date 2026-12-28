import { test, expect } from "vitest";
import { why, format, type Result } from "../src/index.js";

test("overlapping prefixes are eligible", () => {
  expect(why(/aaab/, "aaaaX")).toMatchObject({ index: 3, received: "a" });
  expect(why(/abaac/, "ababaax")).toMatchObject({ index: 6, received: "x" });
});
test("lookahead inspection does not count as consumed text", () => {
  const input = "id=12X something else code=12345Z";
  expect(why(/id=(?=.*!)[0-9]+|code=\d{6}/, input)).toMatchObject({
    index: input.indexOf("Z"),
    received: "Z",
  });
});
test("global searches respect lastIndex and preserve it", () => {
  const re = /ERR-\d{3}/g;
  re.lastIndex = 8;
  const input = "ERR-123 ok";
  const result = why(re, input);
  expect(format(result, input)).toBe(
    "No part of the pattern matched from index 8 onward.",
  );
  expect(re.lastIndex).toBe(8);
  expect(why(re, input + " ERR-0X")).toMatchObject({
    index: input.length + 6,
    received: "X",
  });
  expect(re.lastIndex).toBe(8);
});
test("sticky expressions never search ahead", () => {
  const re = /trace=\d+/y;
  re.lastIndex = 1;
  expect(why(re, "ok trace=1")).toMatchObject({ index: 1, received: "k" });
});
test("large repeated partial matches with groups and line boundaries", () => {
  const block = "WARN-? retry\r\nERROR-? lost\r\n".repeat(20000);
  const input = block + "error-42X\r\n" + block + "WARN-12X";
  const re = /^(?:ERROR|WARN)-\d{3}/im;
  const result = why(re, input);
  expect(result).toMatchObject({ index: block.length + 8, received: "X" });
  expect(format(result, input)).toBe(
    'error-42X\n        ^ expected a digit, got "X"',
  );
});
test("case folding and astral offsets", () => {
  const input = "😀".repeat(100000) + "Key=😀4!";
  expect(why(/key=😀\d{2}/iu, input)).toMatchObject({
    index: input.length - 1,
    received: "!",
  });
});
test("step limit still applies to dense variable-length starts", () => {
  expect(why(/a+b/, "a".repeat(100), { maxSteps: 50 })).toMatchObject({
    reason: "too-complex",
  });
});

// An independent reference for search ranking: force the interpreter to
// try each start via /y, without using the candidate finder.
function exhaustive(re: RegExp, input: string) {
  const sticky = new RegExp(re.source, re.flags + "y");
  let best: Result | undefined;
  let distance = 0;
  for (
    let start = 0;
    start <= input.length;
    start += re.unicode && input.codePointAt(start)! > 65535 ? 2 : 1
  ) {
    sticky.lastIndex = start;
    const result = why(sticky, input);
    if (result.matched) return result;
    if (!result.explained) throw new Error(re.source);
    if (result.index - start > distance) {
      distance = result.index - start;
      best = result;
    }
  }
  return best;
}
test("optimized search agrees with exhaustive diagnostics on 2,000 seeded inputs", () => {
  let seed = 437;
  const pick = <T>(values: T[]) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return values[Math.floor((seed / 2 ** 32) * values.length)];
  };
  const patterns = [
    /aba\d{2}/,
    /aab|b\d{2}c/,
    /\b(?:a|bb)\d+c/i,
    /^[ab]{2}:\d/m,
    /[a-z]\d{2}/iu,
    /😀\d+Z/u,
    /(a?|b):\w+/,
    /\d{2,4}z/,
    /a?bc/,
    /a{0}b\d/,
    /\w+:\d+/,
    /.\dX/u,
    /\Bbb\d/,
  ];
  for (let i = 0; i < 2000; i++) {
    const re = pick(patterns);
    const input = Array.from({ length: 12 }, () =>
      pick(["a", "a", "b", "b", "B", " ", ":", "\n", "1", "2", "😀"]),
    ).join("");
    const reference = exhaustive(re, input);
    const actual = why(re, input);
    if (reference) expect(actual).toEqual(reference);
    else expect(format(actual, input)).toMatch(/^No part/);
  }
}, 30000);

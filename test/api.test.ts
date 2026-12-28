import { expect, test } from "vitest";
import { why, format } from "../src/index.js";
import { trace } from "../src/matcher.js";
test("README example", () => {
  const s = "2024-1-05";
  const r = why(/^\d{4}-\d{2}-\d{2}$/, s);
  expect(r).toMatchObject({
    index: 6,
    received: "-",
    expected: [{ source: "\\d", start: 7, end: 9 }],
  });
  expect(format(r, s)).toBe(s + '\n      ^ expected a digit, got "-"');
});

const examples: [RegExp, string, number, string][] = [
  [/^[a-z]+@[a-z]+\.(com|org)$/, "bob@site.net", 9, '"com" or "org"'],
  [/^#[0-9a-f]{6}$/, "#12fg00", 4, "0-9 or a-f"],
  [/^v\d+\.\d+$/, "v1.2-beta", 4, "a digit or end of text"],
  [/^(?=.*\d)[a-z\d]{8,}$/, "password", 8, "a digit (required by (?=.*\\d))"],
  [/^(?!admin)\w+$/, "admin", 0, "forbidden pattern here"],
  [/^[a-z]+(?:-[a-z]+)*$/, "first--post", 6, "a lowercase ASCII letter"],
  [/^https?:\/\//, "http:/x", 6, '"/"'],
  [/^\d\d:\d\d$/, "12:3", 4, "a digit"],
  [/^[A-Z]{2}\d{2}$/, "AB1!", 3, "a digit"],
  [/^\+\d+$/, "+x", 1, "a digit"],
  [/^foo\b/, "foobar", 3, "a word boundary"],
  [/^a\B/, "a!", 1, "no word boundary"],
  [/^foo\s+bar/i, "FOO-", 3, "whitespace"],
  [/^a.b/s, "a\nc", 2, '"b"'],
  [/^ID:\d+/m, "log\nID:x", 7, "a digit"],
  [/\bERR-\d{3}/, "ERR-x log ERR-12x", 16, "a digit"],
  [/abc/, "abx aby", 2, '"c"'],
  [/^\w+$/, "a-", 1, "a word character"],
  [/^\S+$/, "a b", 1, "a non-whitespace character"],
  [/^a+?b/, "aaa!", 3, '"b"'],
  [/^.{2}$/u, "😀", 2, "a character other than a line break"],
  [/^USD \d+\.\d{2}$/, "USD 9.0", 7, "a digit"],
  [/^\d{5}(-\d{4})?$/, "90210-5", 7, "a digit"],
  [/^GET \//, "GET x", 4, '"/"'],
  [/^\d+\.\d+\.\d+\.\d+$/, "127.0.x", 6, "a digit"],
  [/^user_\d+$/, "user_a", 5, "a digit"],
  [/^yes|^no/i, "maybe", 0, '"yes" or "no"'],
  [/^cat(s)?$/, "cats!", 4, "end of text"],
  [/^file\.json$/, "file.js", 7, '"on"'],
  [/^0x[0-9A-F]+$/i, "0x!", 2, "0-9 or A-F"],
];
test.each(examples)("%s rejects %s", (re, s, index, message) => {
  expect(why(re, s)).toMatchObject({
    matched: false,
    explained: true,
    index,
    message: expect.stringContaining(message),
  });
});
test("conservative fallbacks", () => {
  for (const re of [/(a)\1/, /(?<=x)y/, new RegExp("a", "v")])
    expect(why(re, "!")).toMatchObject({
      explained: false,
      reason: "unsupported",
    });
  expect(why(/(a)\1/, "aa")).toEqual({ matched: true });
  expect(why(/^(a+)+$/, "aaaaaaaaaaaa!", { maxSteps: 50 })).toMatchObject({
    reason: "too-complex",
  });
});
test("sticky and global preserve state", () => {
  for (const re of [/a/g, /a/y]) {
    re.lastIndex = 1;
    expect(why(re, "aa")).toEqual({ matched: true });
    expect(why(re, "ax")).toMatchObject({ matched: false, index: 1 });
    expect(re.lastIndex).toBe(1);
  }
});
test("astral input and split surrogate fallback", () => {
  expect(trace(/^.\d$/u, "😀2", 100).matched).toBe(true);
  expect(why(/^a/u, "😀")).toMatchObject({ received: "😀" });
  const re = /x/uy;
  re.lastIndex = 1;
  expect(why(re, "😀")).toMatchObject({ reason: "unsupported" });
});
test("no arbitrary caret and long lines", () => {
  expect(format(why(/dog/, "cat"), "cat")).not.toContain("^");
  const s = "line\n" + "a".repeat(100) + "!";
  expect(format(why(/^a+b/m, s), s)).toContain(
    "…" + "a".repeat(48) + "!\n" + " ".repeat(49) + "^",
  );
});

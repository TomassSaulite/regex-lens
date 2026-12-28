import { test, expect } from "vitest";
import { why, format } from "../src/index.js";

// Each fixture has a working example and a near miss. The vertical bar
// marks the expected UTF-16 position, including at the end of a string.
const cases: [string, RegExp, string, string, string][] = [
  [
    "UUID",
    /^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$/,
    "123e4567-e89b-12d3-a456-426614174000",
    "123e4567-e89b-12d3-a45|Z-426614174000",
    "a hexadecimal digit",
  ],
  [
    "MAC",
    /^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/,
    "00:AB:CD:12:34:56",
    "00:AB|.CD:12:34:56",
    '":"',
  ],
  [
    "ISO timestamp",
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/,
    "2026-03-07T04:05:06Z",
    "2026-03-07| 04:05:06Z",
    '"T"',
  ],
  ["timezone", /^[+-]\d\d:\d\d$/, "+01:00", "|01:00", '"+" or "-"'],
  [
    "US phone",
    /^\(\d{3}\) \d{3}-\d{4}$/,
    "(212) 555-0112",
    "(212) 555-|x112",
    "a digit",
  ],
  [
    "Canada post",
    /^[A-Z]\d[A-Z] \d[A-Z]\d$/,
    "K1A 0B1",
    "K1A 0|21",
    "an uppercase ASCII letter",
  ],
  [
    "IBAN prefix",
    /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/,
    "GB82WEST12345698765432",
    "GB8|XWEST12345698765432",
    "a digit",
  ],
  [
    "file extension",
    /^.*\.(?:jpg|jpeg|png)$/,
    "photo.jpeg",
    "photo.|gif",
    '"jpg" or "jpeg" or "png"',
  ],
  [
    "missing suffix",
    /^.*?\.pdf$/,
    "report.pdf",
    "report|",
    'expected ".pdf", got end of text',
  ],
  [
    "image data URL",
    /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+=*$/,
    "data:image/png;base64,QQ==",
    "data:image/png|,QQ==",
    '";base64,"',
  ],
  ["binary", /^0b[01]+$/, "0b1011", "0b10|2", "a binary digit"],
  ["permissions", /^0[0-7]{3}$/, "0755", "07|85", "an octal digit"],
  [
    "npm scope",
    /^@[a-z]+\/[a-z]+$/,
    "@acme/core",
    "@acme/|Core",
    "a lowercase ASCII letter",
  ],
  [
    "git ref",
    /^refs\/(?:heads|tags)\/\S+$/,
    "refs/heads/main",
    "refs/|remotes/main",
    '"heads" or "tags"',
  ],
  [
    "path component",
    /^\/users\/[^/]+$/,
    "/users/amy",
    "/users/|/amy",
    'a character other than "/"',
  ],
  [
    "email domain",
    /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/,
    "a@b.io",
    "a@|@b.io",
    'a character other than "@" or whitespace',
  ],
  [
    "Unicode name",
    /^\p{L}+(?: \p{L}+)*$/u,
    "Zoë 李",
    "Zoë |7",
    "a Unicode letter",
  ],
  [
    "Arabic numerals",
    /^\p{Nd}{4}$/u,
    "١٢٣٤",
    "١٢|x٤",
    "a Unicode decimal digit",
  ],
  [
    "Greek token",
    /^\p{Script=Greek}+$/u,
    "Αθήνα",
    "Αθή|vα",
    "a Greek character",
  ],
  ["country code", /^[A-Za-z]{2}$/, "LV", "L|7", "an ASCII letter"],
  ["case insensitive token", /^[a-z]{3}$/i, "AbC", "Ab|1", "case-insensitive"],
  [
    "tracking ID",
    /^[A-Za-z0-9]{8}$/,
    "AB12cd34",
    "AB12|_d34",
    "an ASCII letter or digit",
  ],
  [
    "environment variable",
    /^\$\{[A-Za-z0-9_]+\}$/,
    "${HOME}",
    "${|!HOME}",
    "an ASCII letter, digit or underscore",
  ],
  [
    "HTTP request",
    /^(?:GET|PUT|POST) \S+ HTTP\/\d\.\d$/,
    "GET / HTTP/1.1",
    "GET / HTTP/1|,1",
    '"."',
  ],
  [
    "header",
    /^Content-Type: (?:application\/json|text\/plain)$/im,
    "Content-Type: text/plain",
    "Content-Type: text/|html",
    '"plain"',
  ],
  [
    "log level",
    /^\[(?:INFO|WARN|ERROR)\] .+$/m,
    "[INFO] ok",
    "[|DEBUG] why",
    '"INFO" or "WARN" or "ERROR"',
  ],
  [
    "log search",
    /trace_id=[0-9a-f]{8}/,
    "x trace_id=aaabbb12",
    "trace_id=0! trace_id=badcafe|!",
    "0-9 or a-f",
  ],
  ["line end", /^OK$/m, "OK\n", "OK|!", "end of line"],
  [
    "password uppercase",
    /^(?=.*[A-Z])(?=.*\d).{8,}$/,
    "Password1",
    "password1|",
    "an uppercase ASCII letter",
  ],
  ["no whitespace", /^(?!.*\s).+$/, "myname", "my| name", '" " is not allowed'],
  ["forbidden emoji", /^(?!.*😀).+$/u, "hello", "hi|😀", "is not allowed"],
  [
    "reserved username",
    /^(?!(?:root|admin)$)\w+$/,
    "admin2",
    "|admin",
    "forbidden pattern",
  ],
  ["money", /^(?:EUR|USD) \d+\.\d{2}$/, "EUR 12.30", "EUR 12.3|", "a digit"],
  [
    "semver prerelease",
    /^\d+\.\d+\.\d+-(?:alpha|beta|rc)\.\d+$/,
    "1.0.0-rc.3",
    "1.0.0-rc.|x",
    "a digit",
  ],
  ["CSS unit", /^\d+(?:px|em|rem|%)$/, "12rem", "12p|t", '"x"'],
  ["CSV quote", /^"[^"]*","[^"]*"$/, '"a","b"', '"a","b|', '"\\\""'],
];
test.each(cases)("%s", (name, re, valid, marked, hint) => {
  const index = marked.indexOf("|");
  const input = marked.replace("|", "");
  expect(why(re, valid)).toEqual({ matched: true });
  const result = why(re, input);
  expect(result).toMatchObject({
    matched: false,
    explained: true,
    index,
    message: expect.stringContaining(hint),
  });
  if (result.matched || !result.explained) return;
  for (const e of result.expected)
    expect(re.source.slice(e.start, e.end)).toBe(e.source);
  expect(result.message).not.toMatch(/[\r\n\u2028\u2029]/);
  expect(format(result, input)).toContain("^ " + result.message);
});

test("show invisible characters without moving the caret", () => {
  const input = "id\tX";
  expect(format(why(/^id\t\d$/, input), input)).toBe(
    'id\\tX\n    ^ expected a digit, got "X"',
  );
  expect(why(/^a\d$/, "a\u2028")).toMatchObject({
    message: 'expected a digit, got "\\u2028"',
  });
});
test("keep mandatory wildcard alternatives", () => {
  expect(why(/^(?:.|abc)$/, "")).toMatchObject({
    expected: [{ source: "." }, { source: "abc" }],
  });
});
test("localize a forbidden character and preserve its pattern span", () => {
  const re = /^(?!.*?\s).+$/;
  expect(why(re, "my name here")).toMatchObject({
    index: 2,
    received: " ",
    expected: [{ source: "\\s", start: 7, end: 9, requirement: "(?!.*?\\s)" }],
  });
});
test("prefer the last filename separator and preserve incomplete literal suffixes", () => {
  const re = /^.*\.pdf$/;
  expect(why(re, "report.old.px")).toMatchObject({
    index: 12,
    message: 'expected "df", got "x"',
  });
  expect(why(re, "report.")).toMatchObject({
    index: 7,
    message: 'expected "pdf", got end of text',
  });
});
test("state a missing password requirement once", () => {
  expect(why(/^(?=.*\d).{8,}$/, "password")).toMatchObject({
    message: "missing a digit (required by (?=.*\\d))",
  });
});
test("show a mandatory dot when the minimum length is unmet", () => {
  expect(why(/^.{3,}Z$/s, "ab")).toMatchObject({
    message: "expected any character, got end of text",
  });
});

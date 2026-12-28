import type { AST } from "@eslint-community/regexpp";
export interface Expected {
  label: string;
  source: string;
  start: number;
  end: number;
  requirement?: string;
}
const labels = new Map(
  Object.entries({
    "\\d": "a digit",
    "\\D": "a non-digit",
    "\\s": "whitespace",
    "\\S": "a non-whitespace character",
    "\\w": "a word character",
    "\\W": "a non-word character",
    "\\b": "a word boundary",
    "\\B": "no word boundary",
    "^": "start of text",
    $: "end of text",
    ".": "any character",
    "[0-9]": "a digit",
    "[a-z]": "a lowercase ASCII letter",
    "[A-Z]": "an uppercase ASCII letter",
    "[A-Za-z]": "an ASCII letter",
    "[a-zA-Z]": "an ASCII letter",
    "[A-Za-z0-9]": "an ASCII letter or digit",
    "[a-zA-Z0-9]": "an ASCII letter or digit",
    "[A-Za-z0-9_]": "an ASCII letter, digit or underscore",
    "[a-zA-Z0-9_]": "an ASCII letter, digit or underscore",
    "[0-9a-fA-F]": "a hexadecimal digit",
    "[0-9A-Fa-f]": "a hexadecimal digit",
    "[01]": "a binary digit",
    "[0-7]": "an octal digit",
    "\\p{L}": "a Unicode letter",
    "\\p{Letter}": "a Unicode letter",
    "\\p{N}": "a Unicode number",
    "\\p{Nd}": "a Unicode decimal digit",
    "\\p{Script=Greek}": "a Greek character",
  }),
);
export function describe(n: AST.Element, re: RegExp): Expected {
  let source = n.raw,
    end = n.end,
    label = labels.get(source) ?? source;
  if (n.type === "Character") {
    let literal = String.fromCodePoint(n.value);
    if (n.parent.type === "Alternative") {
      const elements = n.parent.elements;
      for (let i = elements.indexOf(n) + 1; i < elements.length; i++) {
        const part = elements[i];
        if (part.type !== "Character") break;
        literal += String.fromCodePoint(part.value);
        source += part.raw;
        end = part.end;
      }
    }
    label = quote(literal);
  } else if (n.type === "CharacterClass") {
    if (
      re.ignoreCase &&
      ["[a-z]", "[A-Z]", "[a-zA-Z]", "[A-Za-z]"].includes(source)
    )
      label = "a letter in A-Z (case-insensitive)";
    else if (!labels.has(source)) {
      const parts = n.elements.map((e) =>
        e.type === "Character"
          ? quote(String.fromCodePoint(e.value))
          : (labels.get(e.raw) ?? e.raw),
      );
      if (!parts.length)
        label = n.negate ? "any character" : "a character from an empty set";
      else if (parts.length <= 6) {
        const choices = parts.join(" or ");
        label = n.negate ? "a character other than " + choices : choices;
      }
    }
  } else if (n.type === "Assertion") {
    if (n.kind === "lookahead") label = "no match for " + source.slice(3, -1);
    if (re.multiline && n.kind === "end") label = "end of line";
    if (re.multiline && n.kind === "start") label = "start of line";
  } else if (source === "." && !re.dotAll)
    label = "a character other than a line break";
  return { source, start: n.start, end, label };
}

export function visible(text: string) {
  return text.replace(
    /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g,
    (c) => {
      const encoded = JSON.stringify(c).slice(1, -1);
      return encoded === c
        ? "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")
        : encoded;
    },
  );
}
export function quote(text: string) {
  return visible(JSON.stringify(text));
}

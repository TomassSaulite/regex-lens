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
  }),
);
export function describe(n: AST.Element): Expected {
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
    label = JSON.stringify(literal);
  } else if (
    n.type === "CharacterClass" &&
    !n.negate &&
    !labels.has(source) &&
    n.elements.length &&
    n.elements.every((e) => e.type === "CharacterClassRange")
  ) {
    label = n.elements.map((e) => e.raw).join(" or ");
  } else if (n.type === "Assertion" && n.kind === "lookahead")
    label = "no match for " + source.slice(3, -1);
  return { source, start: n.start, end, label };
}

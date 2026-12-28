import type { AST } from "@eslint-community/regexpp";

// After consuming N units, a later attempt has to consume at least N+1
// to win. Test just the mandatory prefix needed to reach that point.
// Never include branches, lookarounds or variable repetitions in the scan.
function prefix(elements: AST.Element[], unicode: boolean) {
  const pieces: { source: string; width: number }[] = [];
  let width = 0;
  for (const part of elements) {
    if (width >= 64 || pieces.length >= 128) break;
    if (part.type === "Assertion") {
      if (part.kind === "lookahead" || part.kind === "lookbehind") break;
      pieces.push({ source: part.raw, width });
      continue;
    }
    const atom = part.type === "Quantifier" ? part.element : part;
    if (
      atom.type !== "Character" &&
      atom.type !== "CharacterSet" &&
      atom.type !== "CharacterClass"
    )
      break;
    // Under /u, a class can consume one or two UTF-16 units. Keep only
    // its first occurrence so shorter matches never get skipped.
    const variable = unicode && atom.type !== "Character";
    const count = part.type === "Quantifier" ? part.min : 1;
    const size = atom.type === "Character" && atom.value > 65535 ? 2 : 1;
    for (let i = 0; i < count && width < 64; i++) {
      width += size;
      pieces.push({ source: "(?:" + atom.raw + ")", width });
      if (variable) break;
    }
    if (variable || (part.type === "Quantifier" && part.max !== part.min))
      break;
  }
  return pieces;
}

export function candidateFinder(tree: AST.Pattern, re: RegExp, input: string) {
  // Expand one leading group such as /\b(?:ERR|WARN)-\d+/. Each
  // alternative must have a usable prefix or we fall back to every start.
  const branches = tree.alternatives.flatMap(({ elements }) => {
    const index = elements.findIndex((e) => e.type !== "Assertion");
    const group = elements[index];
    if (
      index >= 0 &&
      index < 8 &&
      (group.type === "Group" || group.type === "CapturingGroup") &&
      group.alternatives.length <= 16
    ) {
      return group.alternatives.map((alt) =>
        prefix(
          [
            ...elements.slice(0, index),
            ...alt.elements,
            ...elements.slice(index + 1, index + 65),
          ],
          re.unicode,
        ),
      );
    }
    return [prefix(elements, re.unicode)];
  });
  const flags = re.flags.replace(/[gy]/g, "") + "g";
  let previous = -1;
  let scanner: RegExp | undefined;
  return (from: number, distance: number) => {
    const threshold = Math.min(distance, 64);
    if (previous !== threshold) {
      previous = threshold;
      const sources = branches.map((parts) => {
        let source = "";
        for (const piece of parts) {
          source += piece.source;
          if (piece.width > threshold) break;
        }
        return source;
      });
      const source = sources.join("|");
      scanner =
        sources.every(Boolean) && source.length <= 8192
          ? new RegExp(source, flags)
          : undefined;
    }
    if (!scanner) return from;
    scanner.lastIndex = from;
    const found = scanner.exec(input);
    return found ? Math.max(from, found.index) : input.length + 1;
  };
}

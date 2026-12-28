import { candidateFinder } from "./candidates.js";
import {
  RegExpParser,
  visitRegExpAST,
  type AST,
} from "@eslint-community/regexpp";
import { describe, type Expected } from "./labels.js";

export class Unsupported extends Error {}
export class Exhausted extends Error {}

type Task = { next?: Task } & (
  | { kind: "sequence"; elements: AST.Element[]; offset: number }
  | { kind: "repeat"; node: AST.Quantifier; count: number; previous?: number }
  | { kind: "atom"; node: AST.Element }
);
type State = { pos: number; task?: Task };
type Failure = { index: number; expected: Expected[] };
function record(f: Failure, index: number, expected: Expected) {
  if (index > f.index) {
    f.index = index;
    f.expected = [];
  }
  if (
    index === f.index &&
    !f.expected.some(
      (e) => e.start === expected.start && e.end === expected.end,
    )
  )
    f.expected.push(expected);
}

export function startIndex(re: RegExp) {
  return re.global || re.sticky
    ? Math.max(0, Math.trunc(+re.lastIndex) || 0)
    : 0;
}

export function trace(re: RegExp, input: string, budget: number) {
  if (/[^imsugy]/.test(re.flags)) throw new Unsupported();
  const tree = new RegExpParser().parsePattern(re.source, 0, re.source.length, {
    unicode: re.unicode,
  });
  visitRegExpAST(tree, {
    onBackreferenceEnter() {
      throw new Unsupported();
    },
    onAssertionEnter(n) {
      if (n.kind === "lookbehind") throw new Unsupported();
    },
    onModifiersEnter() {
      throw new Unsupported();
    },
  });
  const flags = re.flags.replace(/[gy]/g, "") + "y";
  const optionalDots = new WeakSet<Expected>();
  function useful(items: Expected[]) {
    const specific = items.filter((e) => !optionalDots.has(e));
    return specific.length ? specific : items;
  }
  const atoms = new Map<AST.Element, RegExp>();
  function step() {
    if (--budget < 0) throw new Exhausted();
  }

  let consumed = 0;
  // Each alternative shares the remaining continuation. Only nested assertions
  // need a separate search, so long repetitions don't consume the JS call stack.
  function search(
    branches: AST.Alternative[],
    start: number,
    failure: Failure,
  ): number | undefined {
    // In a leading wildcard search such as ^.*\.(jpg|png)$, failing to
    // find another separator is weaker evidence than reaching the suffix.
    const parts = branches[0].elements;
    const offset = parts[0]?.raw === "^" ? 1 : 0;
    const scan = parts[offset],
      separator = parts[offset + 1];
    const wildcard =
      branches.length === 1 &&
      scan?.type === "Quantifier" &&
      [".*", ".+", ".*?", ".+?"].includes(scan.raw) &&
      separator?.type === "Character"
        ? scan.element
        : undefined;
    const fallback: Failure = { index: -1, expected: [] };
    const stack: State[] = [];
    function branch(alts: AST.Alternative[], pos: number, next?: Task) {
      for (let i = alts.length - 1; i >= 0; i--) {
        step();
        stack.push({
          pos,
          task: {
            kind: "sequence",
            elements: alts[i].elements,
            offset: 0,
            next,
          },
        });
      }
    }
    branch(branches, start);
    while (stack.length) {
      step();
      const { pos, task } = stack.pop()!;
      // Looking ahead can move the diagnostic caret without consuming input.
      if (branches === tree.alternatives)
        consumed = Math.max(consumed, pos - start);
      if (!task) return pos;
      const { next } = task;
      if (task.kind === "sequence") {
        const { elements, offset } = task;
        const node = elements[offset];
        if (!node) {
          stack.push({ pos, task: next });
          continue;
        }
        const rest =
          offset + 1 === elements.length
            ? next
            : { ...task, offset: offset + 1 };
        stack.push({
          pos,
          task:
            node.type === "Quantifier"
              ? { kind: "repeat", node, count: 0, next: rest }
              : { kind: "atom", node, next: rest },
        });
        continue;
      }
      const { node } = task;
      if (task.kind === "repeat") {
        const q = task.node;
        // A zero-width iteration is legal only while satisfying the minimum.
        if (pos === task.previous && task.count > q.min) continue;
        const stop = { pos, task: next };
        if (task.count >= q.min && q.greedy) stack.push(stop);
        if (task.count < q.max)
          stack.push({
            pos,
            task: {
              kind: "atom",
              node: q.element,
              next: { ...task, count: task.count + 1, previous: pos },
            },
          });
        if (task.count >= q.min && !q.greedy) stack.push(stop);
        continue;
      }
      if (node.type === "Group" || node.type === "CapturingGroup") {
        branch(node.alternatives, pos, next);
      } else if (node.type === "Assertion" && node.kind === "lookahead") {
        const inner: Failure = { index: -1, expected: [] };
        const end = search(node.alternatives, pos, inner);
        if ((end !== undefined) !== node.negate)
          stack.push({ pos, task: next });
        else if (node.negate && end !== undefined) {
          const expected = { ...describe(node, re), requirement: node.raw };
          // For (?!.*X) with one character atom X, the successful inner
          // match ends immediately after the forbidden character.
          const [scan, last] = node.alternatives[0].elements;
          if (
            node.alternatives.length === 1 &&
            node.alternatives[0].elements.length === 2 &&
            (scan.raw === ".*" || scan.raw === ".*?") &&
            (last.type === "Character" ||
              last.type === "CharacterClass" ||
              last.type === "CharacterSet")
          ) {
            const width =
              re.unicode && end >= 2 && input.codePointAt(end - 2)! > 65535
                ? 2
                : 1;
            record(failure, end - width, {
              ...describe(last, re),
              label: "no match for " + last.raw,
              requirement: node.raw,
            });
          } else record(failure, pos, expected);
        } else {
          for (const e of useful(inner.expected))
            record(failure, inner.index, {
              ...e,
              requirement: e.requirement ?? node.raw,
            });
        }
      } else {
        // Delegate single character sets, case folding and boundaries to the engine.
        let atom = atoms.get(node);
        if (!atom) {
          atom = new RegExp(node.raw, flags);
          atoms.set(node, atom);
        }
        atom.lastIndex = pos;
        if (atom.test(input)) stack.push({ pos: atom.lastIndex, task: next });
        else {
          const bucket =
            wildcard && (node === wildcard || node === separator)
              ? fallback
              : failure;
          if (pos < bucket.index) continue;
          const item = describe(node, re);
          if (
            node.raw === "." &&
            next?.kind === "repeat" &&
            next.count > next.node.min
          )
            optionalDots.add(item);
          record(bucket, pos, item);
        }
      }
    }
    if (failure.index < 0) Object.assign(failure, fallback);
    return undefined;
  }

  let start = startIndex(re);
  if (
    re.unicode &&
    start > 0 &&
    start < input.length &&
    input.codePointAt(start - 1)! > 65535
  )
    throw new Unsupported();
  let best: Failure = { index: -1, expected: [] };
  let distance = -1;
  const anchored =
    !re.multiline &&
    tree.alternatives.every((a) => {
      const first = a.elements[0];
      return first?.type === "Assertion" && first.kind === "start";
    });
  const find = candidateFinder(tree, re, input);
  while (start <= input.length) {
    consumed = 0;
    const f: Failure = { index: -1, expected: [] };
    if (search(tree.alternatives, start, f) !== undefined)
      return { matched: true as const };
    if (consumed > distance) {
      best = f;
      distance = consumed;
    }
    if (re.sticky || anchored) break;
    // Resume one code point after this start to include overlapping attempts.
    const from =
      start + (re.unicode && input.codePointAt(start)! > 65535 ? 2 : 1);
    start = from > input.length ? from : find(from, distance);
  }
  return {
    matched: false as const,
    ...best,
    expected: useful(best.expected),
    noProgress: distance === 0 && !anchored && !re.sticky,
  };
}

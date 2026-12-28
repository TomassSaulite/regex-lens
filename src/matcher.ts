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
  const atoms = new Map<AST.Element, RegExp>();
  function step() {
    if (--budget < 0) throw new Exhausted();
  }

  // Each alternative shares the remaining continuation. Only nested assertions
  // need a separate search, so long repetitions don't consume the JS call stack.
  function search(
    branches: AST.Alternative[],
    start: number,
    failure: Failure,
  ): boolean {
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
      if (!task) return true;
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
        const ok = search(node.alternatives, pos, inner);
        if (ok !== node.negate) stack.push({ pos, task: next });
        else if (node.negate || !inner.expected.length)
          record(failure, pos, { ...describe(node), requirement: node.raw });
        else {
          const specific = inner.expected.filter((e) => e.source !== ".");
          for (const e of specific.length ? specific : inner.expected)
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
        else if (pos >= failure.index) record(failure, pos, describe(node));
      }
    }
    return false;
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
  for (
    ;
    start <= input.length;
    start += re.unicode && input.codePointAt(start)! > 65535 ? 2 : 1
  ) {
    const f: Failure = { index: -1, expected: [] };
    if (search(tree.alternatives, start, f)) return { matched: true as const };
    if (f.index - start > distance) {
      best = f;
      distance = f.index - start;
    }
    if (re.sticky || anchored) break;
  }
  return {
    matched: false as const,
    ...best,
    noProgress: distance === 0 && !anchored && !re.sticky,
  };
}

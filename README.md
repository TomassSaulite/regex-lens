# why-no-match

```text
2024-1-05
      ^ expected a digit, got "-"
```

Find where a JavaScript regex stopped matching and what it expected there.

```js
import { why, format } from "why-no-match";

const input = "2024-1-05";
const result = why(/^\d{4}-\d{2}-\d{2}$/, input);
console.log(format(result, input));
```

## Try the alpha

This ESM package includes TypeScript declarations. It hasn't been published to npm.
With access to the repository, use Node 24 and run

```sh
git clone https://github.com/TomassSaulite/why-no-match.git
cd why-no-match
npm ci
npm test
npm run demo
```

Open http://127.0.0.1:8000. To install locally in another project, run
`npm pack` here and `npm install /path/to/why-no-match-0.1.0-alpha.0.tgz` there.

## API

`why(pattern, input, { maxSteps: 100000 })` tests a copy of the regex first.
Global and sticky expressions respect the original lastIndex and leave it unchanged.
The third argument is optional.

- A native match returns `{ matched: true }`.
- A rejection with an explanation has `matched: false`, `explained: true`, a zero-based
  `index`, `received` (null at the end), `expected` and a one-line `message`.
  Each expectation has a label, source, start and exclusive end in pattern.source,
  plus the enclosing lookahead when relevant. Offsets count UTF-16 code units.
- Otherwise `matched: false` and `explained: false` come with a reason of
  `unsupported`, `too-complex` or `disagreement`.

`format(result, input)` renders a caret on the relevant line, shortening long lines.
For searches that never advance it returns a message without a caret.
Wide characters and combining marks can affect terminal alignment.

## How it works

The interpreter walks an @eslint-community/regexpp syntax tree, delegating
individual character tests and boundaries to sticky native regexes. It tracks
the furthest failure, combining expectations at the same position. In a search
it prefers the greatest distance from a candidate start, then the earliest start.
A failed positive lookahead can point beyond the characters consumed.
This is a debugging clue, not proof of where to edit the input.

Supports literals, character classes, dot, groups, alternatives, greedy and lazy
quantifiers, anchors, word boundaries, lookaheads and flags i, m, s, u, g and y.
Rejected patterns with lookbehind, backreferences, inline modifiers, d or v flags
are unsupported. The same applies to a starting index beyond the input or
inside a surrogate pair in Unicode mode.

**Use trusted patterns.** The step limit bounds the interpreter only. Native
RegExp runs first and can block on pathological inputs. The demo runs in a
worker with a two-second timeout.

## Development

Run `npm run build` for the ESM build. CI runs on Node 22 and 24. Tests compare
the interpreter directly with native RegExp on 25,000 seeded cases and check
diagnostics on 30 example patterns. The initial browser bundle measures about
62 KiB minified or 16.5 KiB gzipped with esbuild.


# why-no-match

```text
2024-1-05
      ^ expected a digit, got "-"
```

Find where a JavaScript regex stopped matching and what it expected there.
Use the caret view in test failures or read structured expectations in your own UI.

## Install

The package ships as ESM with TypeScript declarations. For a local checkout
before publication, run `npm ci` and `npm pack` in the repository. Then run
`npm install /path/to/why-no-match-0.1.0.tgz` in your project.

For a published release, install from npm with `npm install why-no-match`.

## Quick start

Save this as `example.mjs` and run `node example.mjs`.

```js
import { why, format } from "why-no-match";

const input = "2024-1-05";
const result = why(/^\d{4}-\d{2}-\d{2}$/, input);
console.log(format(result, input));
```

## More examples

For `/^.*\.(?:jpg|jpeg|png)$/`, the matcher finds the dot and checks the extension.

```text
photo.gif
      ^ expected "jpg" or "jpeg" or "png", got "g"
```

Lookaheads can report a missing requirement or point to a forbidden character.

```text
password
        ^ missing a digit (required by (?=.*\d))

my name
  ^ " " is not allowed by (?!.*\s)
```

## Searching logs

```js
const log = "trace_id=bad!\nretry trace_id=01abcdef2345678X";
const result = why(/\btrace_id=[0-9a-f]{16}\b/, log);
console.log(format(result, log));
```

```text
retry trace_id=01abcdef2345678X
                              ^ expected 0-9 or a-f, got "X"
```

The index is absolute in the original input. The caret shows just the
surrounding part of the relevant line. If no attempt consumes anything,
a search returns a message without a caret.

The matcher uses native scans of mandatory prefixes to skip starts that
cannot improve on the best attempt. Overlapping starts remain eligible.
Patterns without a useful prefix, or with many plausible starts, may still
exhaust the step budget. The budget limits interpreter steps, not elapsed
time or native scanning. Pass the full string to `why` and `format`.

## Browser playground

In a checkout with Node 24, run `npm ci` followed by `npm run demo`.
Open [the local playground](http://127.0.0.1:8000). Pick an example, then
edit the pattern, flags or input. Copy the diagnosis or a runnable ESM snippet.

For offline use, run `npm run build:demo` and open `site/index.html`.
The file is self-contained. Checks run in a local worker and stop after
two seconds. Copied JavaScript includes the full input, so remove sensitive
data before sharing.

## API

`why(pattern, input, { maxSteps: 100000 })` tests a copy of the regex first.
Global and sticky expressions respect the original lastIndex and leave it unchanged.
The third argument is optional. Set `maxSteps` to a positive safe integer.
The library exports the TypeScript types `Result` and `Expected`.

```js
import { why } from "why-no-match";

const result = why(/^v\d+\.\d+$/, "v1.2-beta");
if (!result.matched && result.explained) {
  console.log(result.index); // 4
  console.log(result.expected.map(item => item.label)); // ["a digit", "end of text"]
}
```

- A native match returns `{ matched: true }`.
- A rejection with an explanation has `matched: false`, `explained: true`, a zero-based
  `index`, `received` (null at the end), `expected` and a one-line `message`.
  Each expectation has a label, source, start and exclusive end in pattern.source,
  plus the enclosing lookahead when relevant. Offsets count UTF-16 code units.
- Otherwise `matched: false` and `explained: false` come with a reason of
  `unsupported`, `too-complex` or `disagreement`.

`format(result, input)` renders a caret on the relevant line, shortening long lines.
For searches that never advance it returns a message without a caret.
Tabs and control characters are escaped in the caret view. Wide characters and combining marks can affect terminal alignment.

## How it works

The interpreter walks an @eslint-community/regexpp syntax tree, delegating
individual character tests and boundaries to sticky native regexes. It tracks
the furthest failure, combining expectations at the same position. In a search
it prefers the attempt that consumed the most UTF-16 units. Ties go to the
earliest start. Characters inspected only by a lookahead do not count.
For a single branch starting with an optional start anchor, a wildcard
like `.*` or `.+` and a literal, a failure after that literal takes precedence
over a failed search for another copy of it. Optional wildcard expectations
are omitted when a more specific alternative fails at the same position.
A failed positive lookahead can point beyond the characters consumed.
For `(?!.*X)` with a single character atom X, the caret points at the last
forbidden character reached by the greedy scan. A lazy scan picks the first.
This is a debugging clue, not proof of where to edit the input.

## Supported syntax and limits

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
diagnostics on 66 example patterns. Another 2,000 seeded inputs compare search results
against trying each start independently. The browser bundle measures about
65.4 KiB minified or 18.0 KiB gzipped with esbuild.

Run `npm run bench:logs` to generate and check six temporary log files
(4.15–8.3 MB each). This times `why` and `format` together, excluding file I/O.
CI checks the reported positions and messages without a timing threshold.

Run `npm run check` for the full release checks, including a clean install
and TypeScript compilation of the quick start from the packed README.

## License

MIT © 2026 TomassSaulite

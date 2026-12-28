[![why-no-match — JavaScript regex diagnostics. A caret marks the missing digit in 2024-1-05.](https://raw.githubusercontent.com/TomassSaulite/why-no-match/main/docs/banner.svg)](https://tomasssaulite.github.io/why-no-match/)

[![CI](https://github.com/TomassSaulite/why-no-match/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TomassSaulite/why-no-match/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-12695c)](https://github.com/TomassSaulite/why-no-match/blob/main/LICENSE)
![TypeScript declarations included](https://img.shields.io/badge/TypeScript-types_included-3178c6)

**[Open the playground ↗](https://tomasssaulite.github.io/why-no-match/)** · [Quick start](#quick-start) · [API](#api) · [Supported syntax](#supported-syntax-and-limits) · [Contribute](#contributing)

**why-no-match** explains why a JavaScript regular expression rejected a string.
Use the caret in a test failure or read the expected tokens in your own UI.
Native `RegExp` decides whether the input matches.

[![Interactive playground showing photo.gif with the caret under g and three accepted extensions](https://raw.githubusercontent.com/TomassSaulite/why-no-match/main/docs/playground.png)](https://tomasssaulite.github.io/why-no-match/)

## Quick start

Try the [browser playground](https://tomasssaulite.github.io/why-no-match/) without installing anything.
The package is ESM with TypeScript declarations. Version 0.1.0 is prepared for
release and has not been published to npm. To try it locally, build the archive
with Node 24 and npm.

```sh
git clone https://github.com/TomassSaulite/why-no-match.git
cd why-no-match
npm ci
npm pack
```

In your own project, run `npm install /path/to/why-no-match-0.1.0.tgz`.
Save the following as `example.mjs` and run `node example.mjs`.

```js
import { why, format } from "why-no-match";

const input = "2024-1-05";
const result = why(/^\d{4}-\d{2}-\d{2}$/, input);
console.log(format(result, input));
```

```text
2024-1-05
      ^ expected a digit, got "-"
```

The pattern expects two digits for the month. At index 6 the second dash
arrives after just one digit.

## More examples

| Pattern | Input | Diagnostic |
| --- | --- | --- |
| `/^v\d+\.\d+$/` | `v1.2-beta` | `expected a digit or end of text, got "-"` |
| `/^(?=.*\d).{8,}$/` | `password` | `missing a digit (required by (?=.*\d))` |
| `/^(?!.*\s).+$/` | `my name` | `" " is not allowed by (?!.*\s)` |
| `/^\p{L}+$/u` | `Zoë2` | `expected a Unicode letter or end of text, got "2"` |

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

<details>
<summary>How the matcher chooses a stopping point</summary>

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

</details>

## Supported syntax and limits

| Feature | Explanation support |
| --- | --- |
| Characters | Literals, dot, character classes, escapes and Unicode properties with `u` |
| Structure | Groups, alternatives, greedy and lazy quantifiers |
| Assertions | `^`, `$`, `\b`, `\B`, positive and negative lookahead |
| Flags | `i`, `m`, `s`, `u`, `g`, `y` |
| Unsupported on rejection | Lookbehind, backreferences, inline modifiers, `d` and `v` |

Starting beyond the input or inside a surrogate pair in Unicode mode also
returns `unsupported` on rejection. A native match always returns `{ matched: true }`.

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

## Contributing

Found a confusing diagnosis? [Report a minimal example](https://github.com/TomassSaulite/why-no-match/issues/new?template=diagnostic.yml)
with synthetic input. The [contribution guide](https://github.com/TomassSaulite/why-no-match/blob/main/CONTRIBUTING.md)
maps the matcher, message formatting and playground to the relevant files and tests.

## License

MIT © 2026 TomassSaulite

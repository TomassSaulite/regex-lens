# Contributing to regex-lens

## Reproduce the mismatch

Try the [playground](https://tomasssaulite.github.io/regex-lens/) or run it locally.
Replace real passwords, tokens and customer data with a small synthetic example.
Include the regex, flags, input, actual output and the output you expected.
For global or sticky patterns, include the starting `lastIndex`.

## Run locally

Use Node 24 and npm. CI also runs on Node 22.

```sh
git clone https://github.com/TomassSaulite/regex-lens.git
cd regex-lens
npm ci
npm test
npm run demo
```

Open [the local playground](http://127.0.0.1:8000). Refresh after editing the demo.

## Where to start

| Change | Implementation | Test |
| --- | --- | --- |
| Labels and caret output | `src/labels.ts`, `src/index.ts` | `test/api.test.ts`, `test/real-world.test.ts` |
| Jest and Vitest assertions | `src/assertion.ts`, `src/jest.ts`, `src/vitest.ts` | `test/assertions.cjs`, `test/types.mts` |
| Matcher behavior | `src/matcher.ts` | `test/random.test.ts` |
| Finding near misses | `src/candidates.ts` | `test/search.test.ts`, `bench/logs.mjs` |
| Playground | `demo/`, `scripts/demo.mjs` | Build and open `site/index.html` |

For a diagnostic change, add a passing input and a near miss. Assert the index,
message and relevant pattern spans. Native JavaScript decides whether the regex
matches. Keep the interpreter bounded and preserve the caller's `lastIndex`.

`npm test` builds the package and runs Vitest, Jest (ESM and CommonJS), and
TypeScript checks. Add shared assertion cases in `test/assertions.cjs` so
both adapters stay consistent.

Before opening a pull request, run `npm run check`. It runs the test suite,
builds the offline demo, installs the packed module in a temporary project,
compiles and runs the README example, and checks six generated log files.
Include a before-and-after example in your pull request.

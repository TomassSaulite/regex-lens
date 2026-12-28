import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  unlinkSync,
  rmdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { why, format } from "../dist/index.js";
import assert from "node:assert/strict";

const directory = mkdtempSync(join(tmpdir(), "why-no-match-"));
const file = join(directory, "service.log");
const line =
  "2026-03-07T04:05:06Z INFO api GET /health status=200 trace_id=invalid duration=3ms\n";
const block = line.repeat(50000);
const sample =
  "2026-03-07T04:05:07Z WARN api trace_id=01abcdef2345678X retry=2\n";
const pattern = /\btrace_id=[0-9a-f]{16}\b/;
try {
  for (const [name, data, regex = pattern] of [
    ["late", block + block + sample],
    ["earliest tie", block + sample + block + sample],
    ["single line", ".".repeat(8000000) + sample],
    ["HTTP status", block + "GET /health status=50X", /status=5\d{2}/],
    [
      "multiline job",
      "INFO ready\r\nWARN job=?\r\n".repeat(250000) + "ERROR job=123X",
      /^(?:ERROR|WARN) job=\d{4}/m,
    ],
    ["absent", "INFO ok\n".repeat(1000000)],
  ]) {
    writeFileSync(file, data);
    const input = readFileSync(file, "utf8");
    const start = performance.now();
    const result = why(regex, input);
    const view = format(result, input);
    console.log(
      name,
      input.length,
      "bytes",
      (performance.now() - start).toFixed(1),
      "ms",
      view,
    );
    const index = input.indexOf("X");
    if (result.matched || !result.explained) {
      process.exitCode = 1;
      continue;
    }
    if (index < 0) assert.match(view, /^No part/);
    else {
      assert.equal(result.index, index);
      assert.equal(result.received, "X");
      assert.ok(view.length < 180);
      assert.match(view, /\^ expected/);
    }
  }
} finally {
  try {
    unlinkSync(file);
  } finally {
    rmdirSync(directory);
  }
}

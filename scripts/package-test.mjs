import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  readdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Install the actual archive outside the checkout so workspace dependencies
// cannot mask a missing runtime dependency or declaration.
const dir = mkdtempSync(join(tmpdir(), "why-no-match-test-"));
const run = (args, cwd = dir) =>
  execFileSync(process.execPath, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, npm_config_dry_run: "false" },
  });
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const npm = process.env.npm_execpath;
try {
  run([npm, "pack", "--pack-destination", dir], process.cwd());
  const archives = readdirSync(dir).filter((name) => name.endsWith(".tgz"));
  assert.equal(archives.length, 1);
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  run([
    npm,
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "./" + archives[0],
  ]);
  const readme = readFileSync(
    join(dir, "node_modules", pkg.name, "README.md"),
    "utf8",
  );
  const example = readme.match(/\x60{3}js\r?\n([\s\S]*?)\x60{3}/)?.[1];
  assert.ok(example, "missing quick start");
  writeFileSync(join(dir, "example.ts"), example);
  run([
    resolve("node_modules/typescript/bin/tsc"),
    "--strict",
    "--target",
    "es2022",
    "--module",
    "nodenext",
    "example.ts",
  ]);
  const output = execFileSync(process.execPath, ["example.js"], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.equal(
    output.trim().replaceAll("\r\n", "\n"),
    '2024-1-05\n      ^ expected a digit, got "-"',
  );
  console.log("Packed TypeScript example passed.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

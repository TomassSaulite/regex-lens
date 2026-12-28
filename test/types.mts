import { expect as jestExpect } from "@jest/globals";
import { expect as vitestExpect } from "vitest";
import "regex-lens/jest";
import "regex-lens/vitest";

jestExpect("abc").toMatchRegex(/abc/, { maxSteps: 100 });
vitestExpect("abc").not.toMatchRegex(/def/);
await jestExpect(Promise.resolve("a")).resolves.toMatchRegex(/a/);
await vitestExpect(Promise.resolve("a")).resolves.toMatchRegex(/a/);
// @ts-expect-error pattern must be a regex
jestExpect("abc").toMatchRegex("abc");
// @ts-expect-error invalid budget
vitestExpect("abc").toMatchRegex(/a/, { maxSteps: "1" });

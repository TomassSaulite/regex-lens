import { expect } from "vitest";
import { toMatchRegex, type RegexMatchers } from "./assertion.js";
declare module "vitest" {
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    T = unknown,
  > extends RegexMatchers<R> {}
}
expect.extend({ toMatchRegex });

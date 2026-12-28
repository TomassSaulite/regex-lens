import { expect } from "@jest/globals";
import { toMatchRegex, type RegexMatchers } from "./assertion.js";
declare module "expect" {
  interface Matchers<
    R extends void | Promise<void>,
    T = unknown,
  > extends RegexMatchers<R> {}
}
declare global {
  namespace jest {
    interface Matchers<R, T = {}> extends RegexMatchers<R> {}
  }
}
expect.extend({ toMatchRegex });

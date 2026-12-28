module.exports = function suite(test, expect) {
  test("accepts matches and negated mismatches", () => {
    expect("2024-12-05").toMatchRegex(/^\d{4}-\d{2}-\d{2}$/);
    expect("cat").not.toMatchRegex(/dog/);
  });
  test("shows the pattern and caret on a near miss", () => {
    const date = /^\d{4}-\d{2}-\d{2}$/;
    expect(() => expect("2024-1-05").toMatchRegex(date)).toThrow(
      "Expected input to match " +
        date +
        '\n\n2024-1-05\n      ^ expected a digit, got "-"',
    );
  });
  test("explains negated failures", () => {
    expect(() => expect("abc").not.toMatchRegex(/b/)).toThrow(
      'Expected "abc" not to match /b/',
    );
  });
  test("honors the budget and unsupported syntax", () => {
    expect(() =>
      expect("aaaa!").toMatchRegex(/^(a+)+$/, { maxSteps: 1 }),
    ).toThrow("too-complex");
    expect(() => expect("ab").toMatchRegex(/^(a)\1$/)).toThrow("unsupported");
    expect("aa").toMatchRegex(/^(a)\1$/);
  });
  test("rejects misuse even when negated", () => {
    expect(() => expect(123).not.toMatchRegex(/\d/)).toThrow(
      "expects a string",
    );
    expect(() => expect("hi").toMatchRegex("hi")).toThrow("expects a RegExp");
  });
  test("preserves state and respects starting offsets", () => {
    for (const pattern of [/a/g, /a/y]) {
      pattern.lastIndex = 1;
      expect("ab").not.toMatchRegex(pattern);
      expect("ba").toMatchRegex(pattern);
      expect(pattern.lastIndex).toBe(1);
    }
  });
  test("works with promise assertions", async () => {
    await expect(Promise.resolve("id=2")).resolves.toMatchRegex(/id=\d/);
  });
  test("keeps the relevant line of a log", () => {
    expect(() => expect("log\nID:x").toMatchRegex(/^ID:\d/m)).toThrow(
      'ID:x\n   ^ expected a digit, got "x"',
    );
  });
};

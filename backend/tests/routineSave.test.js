import { expect, test } from "bun:test";

test("routine save validation and transaction boundaries", () => {
  // Isolate module mocks from the product-import tests, which mock the same repositories.
  const result = Bun.spawnSync([process.execPath, "tests/fixtures/routineSaveChecks.js"], {
    cwd: new URL("..", import.meta.url).pathname,
    env: process.env,
  });
  expect(result.exitCode, new TextDecoder().decode(result.stderr)).toBe(0);
});

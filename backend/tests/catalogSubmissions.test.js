import { expect, test } from "bun:test";
import { createSubmissionTrackingId } from "../src/lib/submissionTrackingId";
import { parseSubmissionIds, submissionsCsv } from "../src/lib/catalogSubmissions";

test("submission selections are bounded positive integers and deduplicated", () => {
  expect(parseSubmissionIds([3, 1, 3])).toEqual([3, 1]);
  for (const ids of [null, [], ["1"], [0], [1.5], [Infinity], Array(101).fill(1)]) {
    expect(() => parseSubmissionIds(ids)).toThrow();
  }
});

test("CSV keeps brand/name content escaped and neutralizes spreadsheet formulas", () => {
  expect(submissionsCsv([{ trackingId: 'first-id', brand: 'A, "B"', name: 'Line\nTwo' }, { trackingId: 'second-id', brand: ' \t=1+1', name: '@SUM(A1)' }]))
    .toBe('\uFEFFsubmission_tracking_id,brand,name\r\n"first-id","A, ""B""","Line\nTwo"\r\n"second-id","\' \t=1+1","\'@SUM(A1)"\r\n');
});

test("queue status transactions retain rows and reject incomplete exports", () => {
  const result = Bun.spawnSync([process.execPath, "tests/fixtures/catalogSubmissionChecks.js"], {
    cwd: new URL("..", import.meta.url).pathname, env: process.env,
  });
  expect(result.exitCode, new TextDecoder().decode(result.stderr)).toBe(0);
});


test("submission tracking IDs are distinct UUIDv7 values with a current timestamp", () => {
  const before = Date.now();
  const first = createSubmissionTrackingId();
  const second = createSubmissionTrackingId();
  expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(first).not.toBe(second);
  const timestamp = Number.parseInt(first.replace(/-/g, "").slice(0, 12), 16);
  expect(timestamp).toBeGreaterThanOrEqual(before);
  expect(timestamp).toBeLessThanOrEqual(Date.now());
});

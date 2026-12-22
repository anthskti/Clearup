// ------ Batch notes PATCH ------
// What: exercises the real controller/service/repository with fake models and transactions.
// Happy paths: save multiple notes, reload step order, preserve omitted fields and custom rows.
// Duplicate path: merge repeated product IDs, with the last supplied field value winning.
// Bad-input paths: reject malformed batches and invalid/foreign products before any writes.
// Failure paths: roll back earlier edits when a later row disappears or its write fails.
// Authorization paths: reject anonymous users (401) and non-owners (403) without changes.
// ------
import { expect, test } from "bun:test";

// Named cases keep failures visible individually; subprocesses isolate shared model mocks.
test.each([
  ["custom row", "edits custom notes by routine item ID without changing catalog items or submissions"],
  ["foreign row", "rejects an item from another routine"],
  ["ambiguous target", "rejects both identity fields"],
  ["alias target", "rejects two identifiers targeting the same row"],
  ["preservation", "saves multiple edits and reloads orders while preserving omitted fields and custom items"],
  ["duplicates", "merges duplicate IDs and applies the last supplied value once"],
  ["missing updates", "rejects missing updates before writing"],
  ["non-array updates", "rejects non-array updates before writing"],
  ["empty updates", "rejects an empty batch before writing"],
  ["too many updates", "rejects 21 updates against the 20-item limit before writing"],
  ["null entry", "rejects a null entry without saving the valid first edit"],
  ["invalid product ID", "rejects an invalid product ID without saving the valid first edit"],
  ["no editable fields", "rejects an entry with no editable fields without saving the valid first edit"],
  ["non-string note", "rejects a non-string note without saving the valid first edit"],
  ["oversized note", "rejects a note over 200 characters including trailing spaces without saving the valid first edit"],
  ["negative order", "rejects a negative step order without saving the valid first edit"],
  ["fractional order", "rejects a fractional step order without saving the valid first edit"],
  ["foreign-routine product", "rejects a product belonging to another routine without saving the valid first edit"],
  ["missing product", "rejects a missing product without saving the valid first edit"],
  ["missing", "rolls back earlier edits when a later row disappears after validation"],
  ["database", "rolls back earlier edits when a later database write fails"],
  ["anonymous", "returns 401 for an anonymous request without writing"],
  ["non-owner", "returns 403 for a non-owner request without writing"],
])("batch notes [%s]: %s", (name) => {
  const result = Bun.spawnSync([process.execPath, "tests/fixtures/routineNotesChecks.js", name], {
    cwd: new URL("..", import.meta.url).pathname,
    env: process.env,
  });
  expect(result.exitCode, new TextDecoder().decode(result.stderr)).toBe(0);
});

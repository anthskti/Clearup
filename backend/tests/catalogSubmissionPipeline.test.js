import { expect, test } from "bun:test";
import { CATALOG_SUBMISSION_STATUSES, isCatalogSubmissionStatus } from "../src/lib/catalogSubmissions";
import { up, down } from "../src/migrations/020-catalog-submission-research-statuses";

test("only the five explicit research statuses are accepted", () => {
  for (const status of CATALOG_SUBMISSION_STATUSES) expect(isCatalogSubmissionStatus(status)).toBe(true);
  for (const status of ["exported", "", null, [], "complete"]) expect(isCatalogSubmissionStatus(status)).toBe(false);
});

function migrationContext(statuses) {
  const statements = [];
  const sequelize = {
    transaction: async callback => callback({}),
    query: async sql => {
      statements.push(sql);
      if (sql.startsWith("SELECT COUNT")) return [[{ count: statuses.filter(status => status === "completed" || status === "needs_research").length }]];
      if (sql.startsWith("UPDATE")) {
        const from = sql.includes("WHERE status = 'exported'") ? "exported" : "researching";
        const to = from === "exported" ? "researching" : "exported";
        statuses.forEach((status, index) => { if (status === from) statuses[index] = to; });
      }
      return [[]];
    },
  };
  return { context: { sequelize }, statements };
}

test("migration maps legacy exports idempotently without deleting rows", async () => {
  const statuses = ["pending", "exported", "dismissed"];
  const options = migrationContext(statuses);
  await up(options);
  await up(options);
  expect(statuses).toEqual(["pending", "researching", "dismissed"]);
  await down(options);
  expect(statuses).toEqual(["pending", "exported", "dismissed"]);
  expect(options.statements.some(sql => /DELETE|TRUNCATE/.test(sql))).toBe(false);
});

test("rollback refuses to discard completed or needs-research decisions", async () => {
  for (const status of ["completed", "needs_research"]) {
    const statuses = [status, "researching"];
    const options = migrationContext(statuses);
    await expect(down(options)).rejects.toThrow("Cannot roll back");
    expect(statuses).toEqual([status, "researching"]);
    expect(options.statements.some(sql => sql.startsWith("UPDATE"))).toBe(false);
  }
});

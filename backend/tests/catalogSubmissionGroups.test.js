import { expect, test } from "bun:test";
import { catalogSubmissionPage, groupCatalogSubmissions, submissionGroupKey } from "../src/lib/catalogSubmissionGroups";

const row = (id, brand, name, status = "pending") => ({
  id, trackingId: `tracking-${id}`, brand, name, category: "serum", status,
  createdAt: new Date(`2026-12-${String(id).padStart(2, "0")}T00:00:00Z`),
});

test("identity normalizes case and whitespace but preserves variants and field boundaries", () => {
  expect(submissionGroupKey(" SKIN1004 ", "Centella  Ampoule")).toBe(submissionGroupKey("skin1004", " centella\tampoule "));
  expect(submissionGroupKey("A B", "C")).not.toBe(submissionGroupKey("A", "B C"));
  expect(submissionGroupKey("Brand", "Balm 50ml")).not.toBe(submissionGroupKey("Brand", "Balm 100ml"));
});

test("groups before pagination, uses stable oldest tracking identity and newest request ordering", () => {
  const rows = [row(1, "Brand", "Balm"), row(2, "Other", "Serum"), row(3, " brand ", "BALM")];
  const page = catalogSubmissionPage(rows, "pending", 1, 0);
  expect(page.total).toBe(2);
  expect(page.counts.pending).toBe(2);
  expect(page.submissions[0]).toMatchObject({ id: 1, trackingId: "tracking-1", submissionCount: 2 });
  expect(page.submissions[0].submissions.map(row => row.id)).toEqual([1, 3]);
  expect(catalogSubmissionPage(rows, "pending", 1, 1).submissions[0].id).toBe(2);
});

test("resolved and failed groups stay out of pending when new duplicates arrive", () => {
  const rows = [row(1, "A", "Balm", "dismissed"), row(2, "A", "Balm"), row(3, "B", "Serum", "needs_research"), row(4, "B", "Serum", "researching")];
  expect(catalogSubmissionPage(rows, "pending", 50, 0).total).toBe(0);
  expect(groupCatalogSubmissions(rows).map(group => group.status)).toEqual(["needs_research", "dismissed"]);
  expect(groupCatalogSubmissions([...rows, row(5, "A", "Balm", "completed")]).find(group => group.brand === "A").status).toBe("completed");
});

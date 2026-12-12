import type { CatalogSubmissionStatus } from "./catalogSubmissions";
import type { ProductCategory } from "../config/productCategories";

import { CATALOG_SUBMISSION_STATUSES } from "./catalogSubmissions";

type SubmissionRow = {
  id: number;
  trackingId: string;
  brand: string;
  name: string;
  category: ProductCategory;
  status: CatalogSubmissionStatus;
  createdAt: Date;
};

export function submissionGroupKey(brand: string, name: string): string {
  const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
  return JSON.stringify([normalize(brand), normalize(name)]);
}

export function groupCatalogSubmissions(rows: SubmissionRow[]) {
  const grouped = new Map<string, SubmissionRow[]>();
  for (const row of rows) {
    const key = submissionGroupKey(row.brand, row.name);
    const members = grouped.get(key) ?? [];
    members.push(row);
    grouped.set(key, members);
  }
  return [...grouped.values()].map(members => {
    members.sort((a, b) => a.id - b.id);
    const representative = members[0]!;
    // Legacy duplicates can have mixed statuses. Resolved work must not reopen.
    const priority: CatalogSubmissionStatus[] = ["completed", "dismissed", "needs_research", "researching", "pending"];
    const status = priority.find(value => members.some(row => row.status === value)) ?? "pending";
    const createdAt = new Date(Math.max(...members.map(row => new Date(row.createdAt).getTime())));
    return {
      id: representative.id, trackingId: representative.trackingId,
      brand: representative.brand, name: representative.name, category: representative.category,
      status, createdAt, submissionCount: members.length,
      submissions: members.map(row => ({ id: row.id, trackingId: row.trackingId, createdAt: row.createdAt })),
    };
  }).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id);
}

export function catalogSubmissionPage(rows: SubmissionRow[], status: CatalogSubmissionStatus, limit: number, offset: number) {
  const groups = groupCatalogSubmissions(rows);
  const counts = Object.fromEntries(CATALOG_SUBMISSION_STATUSES.map(value => [value, groups.filter(group => group.status === value).length])) as Record<CatalogSubmissionStatus, number>;
  const filtered = groups.filter(group => group.status === status);
  return { submissions: filtered.slice(offset, offset + limit), total: filtered.length, counts };
}

export const CATALOG_SUBMISSION_STATUSES = [
  "pending", "researching", "needs_research", "completed", "dismissed",
] as const;

export type CatalogSubmissionStatus = typeof CATALOG_SUBMISSION_STATUSES[number];

export function isCatalogSubmissionStatus(value: unknown): value is CatalogSubmissionStatus {
  return typeof value === "string" && CATALOG_SUBMISSION_STATUSES.some(status => status === value);
}

export class CatalogSubmissionError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function parseSubmissionIds(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 100 ||
      raw.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw new CatalogSubmissionError("Select between 1 and 100 valid submission IDs.");
  }
  return [...new Set(raw as number[])];
}

// Quote every cell and neutralize spreadsheet formulas, including leading whitespace.
export function submissionsCsv(rows: { trackingId: string; brand: string; name: string }[]): string {
  const cell = (value: string) => {
    const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return '\uFEFFsubmission_tracking_id,brand,name\r\n' + rows.map(row => `${cell(row.trackingId)},${cell(row.brand)},${cell(row.name)}\r\n`).join("");
}

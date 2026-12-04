export type Region = "CA" | "US";
export type Currency = "CAD" | "USD";

export const DEFAULT_REGION: Region = "CA";
export const currencyForRegion = (region: Region): Currency => region === "CA" ? "CAD" : "USD";

export function parseRegion(value: string | null | undefined): Region {
  return value === "US" ? "US" : "CA";
}

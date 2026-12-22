export const REGION_CONFIG = {
  CA: { currency: "CAD" },
  US: { currency: "USD" },
} as const;

export type Region = keyof typeof REGION_CONFIG;
export type Currency = (typeof REGION_CONFIG)[Region]["currency"];
export const DEFAULT_REGION: Region = "CA";
export const REGION_QUERY_ERROR = `region must be ${Object.keys(REGION_CONFIG).join(" or ")}`;

export function isRegion(value: unknown): value is Region {
  return typeof value === "string" && Object.hasOwnProperty.call(REGION_CONFIG, value);
}

// Only omitted query values default; malformed or unsupported values remain invalid.
export function parseRegionQuery(value: unknown): Region | undefined {
  if (value === undefined) return DEFAULT_REGION;
  return isRegion(value) ? value : undefined;
}

export function currencyForRegion(region: Region): Currency {
  return REGION_CONFIG[region].currency;
}

// CSV imports may include a currency for validation; only the region is stored.
export function parseOfferRegion(region: unknown, suppliedCurrency?: unknown): { region: Region } | undefined {
  if (!isRegion(region)) return undefined;
  const currency = currencyForRegion(region);
  if (suppliedCurrency !== undefined && suppliedCurrency !== currency) return undefined;
  return { region };
}

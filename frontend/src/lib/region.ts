export const REGION_CONFIG = {
  CA: { name: "Canada", currency: "CAD", flag: "/flags/can-flag.svg" },
  US: { name: "United States", currency: "USD", flag: "/flags/us-flag.svg" },
} as const;

export type Region = keyof typeof REGION_CONFIG;
export type Currency = (typeof REGION_CONFIG)[Region]["currency"];
export const DEFAULT_REGION: Region = "CA";
export const REGIONS = (Object.keys(REGION_CONFIG) as Region[]).map((region) => ({
  region,
  ...REGION_CONFIG[region],
}));

export function isRegion(value: unknown): value is Region {
  return typeof value === "string" && Object.hasOwnProperty.call(REGION_CONFIG, value);
}

export function currencyForRegion(region: Region): Currency {
  return REGION_CONFIG[region].currency;
}

export function parseRegion(value: string | null | undefined): Region {
  return isRegion(value) ? value : DEFAULT_REGION;
}

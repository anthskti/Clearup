import type { Region } from "./region";

const AMAZON_REGIONS: Record<string, Region> = {
  "amazon.ca": "CA",
  "amazon.com": "US",
};

function amazonRegionForHostname(hostname: string): Region | undefined {
  for (const [domain, region] of Object.entries(AMAZON_REGIONS)) {
    if (hostname === domain || hostname.endsWith(`.${domain}`)) return region;
  }
  return undefined;
}

export function normalizeAmazonMerchant(name: string | undefined): string | undefined {
  const alias = name?.trim().toLowerCase();
  return alias && Object.hasOwnProperty.call(AMAZON_REGIONS, alias) ? "Amazon" : name;
}

// CSV aliases and URLs can independently identify an Amazon market. Other
// merchants and malformed URLs keep their existing validation behavior.
export function merchantRegionMismatch(
  website: string | undefined,
  region: Region | undefined,
  merchantName?: string,
): boolean {
  if (!region) return false;
  const alias = merchantName?.trim().toLowerCase();
  const aliasRegion = alias && Object.hasOwnProperty.call(AMAZON_REGIONS, alias)
    ? AMAZON_REGIONS[alias]
    : undefined;
  if (aliasRegion && aliasRegion !== region) return true;

  if (!website) return false;
  try {
    const websiteRegion = amazonRegionForHostname(new URL(website).hostname.toLowerCase());
    return websiteRegion !== undefined && websiteRegion !== region;
  } catch {
    return false;
  }
}

export class MerchantRegionMismatchError extends Error {
  constructor() {
    super("Amazon website domain does not match offer region");
    this.name = "MerchantRegionMismatchError";
  }
}

export function validateMerchantRegion(website: string | undefined, region: Region): void {
  if (merchantRegionMismatch(website, region)) throw new MerchantRegionMismatchError();
}

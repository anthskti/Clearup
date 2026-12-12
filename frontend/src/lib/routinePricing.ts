import type { RoutineWithProducts } from "@/types/routine";
import type { ProductMerchantWithDetails } from "@/types/merchant";
import { currencyForRegion, DEFAULT_REGION, type Region } from "@/lib/region";
import { getCatalogMerchantOffersByProductIds } from "@/lib/catalogMerchantOffers";
import { pickLowestPriceOffer } from "@/lib/products";

export interface RoutinePriceSummary {
  total: number;
  priced: number;
  missing: number;
}

export function summarizeRoutinePrices(
  routines: RoutineWithProducts[],
  offers: Record<number, ProductMerchantWithDetails[]>,
  region: Region = DEFAULT_REGION,
): Record<number, RoutinePriceSummary> {
  const summaries: Record<number, RoutinePriceSummary> = {};
  for (const routine of routines) {
    const products = routine.products ?? [];
    let total = 0;
    let priced = 0;
    for (const item of products) {
      const productId = item.product?.id;
      const price = item.productId === null
        ? item.customCurrency === currencyForRegion(region) ? item.customPrice : null
        : productId ? pickLowestPriceOffer(offers[productId] ?? [])?.price : undefined;
      if (price == null) continue;
      total += price;
      priced += 1;
    }
    summaries[routine.id] = { total, priced, missing: products.length - priced };
  }
  return summaries;
}

// Null means the caller cancelled; it must leave its displayed prices untouched.
export async function loadRoutinePrices(
  routines: RoutineWithProducts[],
  region: Region,
  signal: AbortSignal,
): Promise<Record<number, RoutinePriceSummary> | null> {
  const productIds = new Set<number>();
  for (const routine of routines) {
    for (const item of routine.products ?? []) {
      const id = item.product?.id;
      if (typeof id === "number" && Number.isSafeInteger(id) && id > 0) productIds.add(id);
    }
  }

  try {
    const { offers } = await getCatalogMerchantOffersByProductIds([...productIds], { signal }, region);
    if (signal.aborted) return null;
    return summarizeRoutinePrices(routines, offers, region);
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  }
}

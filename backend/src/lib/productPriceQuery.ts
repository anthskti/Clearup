import { DEFAULT_REGION, parseRegionQuery, type Region } from "./region";

interface ProductPriceFilters {
  region?: Region;
  minPrice?: number;
  maxPrice?: number;
}

// Keep the minimum calculation separate from the range check: filtering offers
// before MIN would incorrectly match a product whose cheapest offer is too low.
export function buildProductPriceCondition(filters: ProductPriceFilters): string | undefined {
  const hasMinPrice = filters.minPrice !== undefined && Number.isFinite(filters.minPrice) && filters.minPrice > 0;
  const hasMaxPrice = filters.maxPrice !== undefined && Number.isFinite(filters.maxPrice) && filters.maxPrice >= 0;
  if (!hasMinPrice && !hasMaxPrice) return undefined;

  // Values interpolated into this literal are limited to configured region codes
  // and finite numbers; other catalog filters stay in Sequelize's WHERE builder.
  const region = parseRegionQuery(filters.region) ?? DEFAULT_REGION;
  const priceBounds = [
    hasMinPrice ? `price >= ${filters.minPrice}` : "",
    hasMaxPrice ? `price <= ${filters.maxPrice}` : "",
  ].filter(Boolean).join(" AND ");

  return `"Product".id IN (
    WITH regional_product_prices AS (
      SELECT "productId", MIN(price) AS price
      FROM product_merchants
      WHERE region = '${region}'
        AND price IS NOT NULL
      GROUP BY "productId"
    )
    SELECT "productId"
    FROM regional_product_prices
    WHERE ${priceBounds}
  )`;
}

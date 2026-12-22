import type { BuilderProduct } from "@/types/builder";
import type { Currency } from "@/lib/region";

export function builderPriceInCurrency(product: BuilderProduct, currency: Currency): number | null {
  return product.kind === "custom" && product.currency !== currency ? null : product.price;
}

export function summarizeBuilderProducts(products: BuilderProduct[], currency: Currency) {
  let total = 0;
  let priced = 0;
  let userPriced = 0;
  let otherCurrency = 0;
  for (const product of products) {
    const price = builderPriceInCurrency(product, currency);
    if (price !== null) {
      total += price;
      priced += 1;
      if (product.kind === "custom") userPriced += 1;
    } else if (product.kind === "custom" && product.price !== null) {
      otherCurrency += 1;
    }
  }
  return { total, priced, userPriced, otherCurrency, missing: products.length - priced };
}

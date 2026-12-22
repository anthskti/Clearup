import type { RoutineProductWithDetails } from "@/types/routine";
import type { BuilderItemId } from "@/types/builder";

export const CUSTOM_PRODUCT_IMAGE = "/assets/clearupbottle.webp";

// Draft custom IDs and saved row IDs live in separate contexts; neither is a catalog ID.
export function savedRoutineItemKey(item: RoutineProductWithDetails): BuilderItemId {
  return item.productId ?? `custom:${item.id}`;
}

export function savedRoutineItemDetails(item: RoutineProductWithDetails) {
  return item.productId === null
    ? { name: item.customName ?? "Custom product", brand: item.customBrand ?? "", imageUrls: [CUSTOM_PRODUCT_IMAGE] }
    : { name: item.product?.name ?? "Product unavailable", brand: item.product?.brand ?? "", imageUrls: item.product?.imageUrls ?? [] };
}

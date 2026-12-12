import type { RoutineSlot } from "@/hooks/useBuilderRoutine";
import type { CustomBuilderProduct } from "@/types/builder";
import type { ProductCategory } from "@/types/product";

const categories: ProductCategory[] = [
  "cleanser", "toner", "essence", "serum", "eyecare", "moisturizer", "sunscreen", "other",
];

type StoredCatalogProduct = {
  id: number;
  name: string;
  brand: string;
  price: number | null;
  imageUrls: string[];
  merchant?: string;
  merchantLogo?: string;
  merchantLink?: string;
};

type StoredCustomProduct = Pick<CustomBuilderProduct,
  "id" | "kind" | "name" | "brand" | "price" | "currency"
>;

export type StoredBuilderProduct = StoredCatalogProduct | StoredCustomProduct;
export type StoredBuilderSlot = {
  id: ProductCategory;
  label: string;
  products: StoredBuilderProduct[];
};

// Persist only display fields and the source details needed to save a routine.
export function slimRoutineForStorage(routine: RoutineSlot[]): StoredBuilderSlot[] {
  return routine.map((slot) => ({
    id: slot.id,
    label: slot.label,
    products: slot.products.map((product): StoredBuilderProduct => product.kind === "custom" ? {
      id: product.id, kind: "custom", name: product.name, brand: product.brand,
      price: product.price, currency: product.currency,
    } : {
      id: product.id, name: product.name, brand: product.brand, price: product.price,
      imageUrls: product.imageUrls.slice(0, 1),
      merchant: product.merchant, merchantLogo: product.merchantLogo, merchantLink: product.merchantLink,
    }),
  }));
}

function normalizeProduct(raw: unknown): StoredBuilderProduct | null {
  if (!raw || typeof raw !== "object") return null;
  const product = raw as Record<string, unknown>;
  if (typeof product.name !== "string" || typeof product.brand !== "string") return null;
  const { name, brand } = product;
  const price = typeof product.price === "number" && Number.isFinite(product.price) && product.price >= 0
    ? product.price : null;

  if (product.kind === "custom") {
    if (typeof product.id !== "string" || !product.id.startsWith("custom:") || product.id.length <= 7) return null;
    const currency = product.currency === "CAD" || product.currency === "USD" ? product.currency : null;
    const validPrice = price !== null && price <= 99_999_999.99 && /^\d+(\.\d{1,2})?$/.test(String(price));
    return {
      id: product.id as CustomBuilderProduct["id"], kind: "custom", name, brand,
      price: validPrice && currency ? price : null,
      currency: validPrice && currency ? currency : null,
    };
  }

  if (typeof product.id !== "number" || !Number.isSafeInteger(product.id) || product.id < 1) return null;
  return {
    id: product.id, name, brand, price,
    imageUrls: Array.isArray(product.imageUrls)
      ? product.imageUrls.filter((url): url is string => typeof url === "string").slice(0, 1) : [],
    merchant: typeof product.merchant === "string" ? product.merchant : undefined,
    merchantLogo: typeof product.merchantLogo === "string" ? product.merchantLogo : undefined,
    merchantLink: typeof product.merchantLink === "string" ? product.merchantLink : undefined,
  };
}

export function normalizeStoredSlots(raw: unknown): StoredBuilderSlot[] {
  if (!Array.isArray(raw)) return [];
  const slots: StoredBuilderSlot[] = [];
  for (const value of raw) {
    if (!value || typeof value !== "object") continue;
    const slot = value as Record<string, unknown>;
    const category = categories.find((category) => category === slot.id);
    if (!category) continue;
    const products = Array.isArray(slot.products) && slot.products.length
      ? slot.products : slot.product ? [slot.product] : [];
    slots.push({
      id: category,
      label: typeof slot.label === "string" ? slot.label : category,
      products: products.map(normalizeProduct).filter((product) => product !== null),
    });
  }
  return slots;
}

export function expandStoredRoutine(slots: StoredBuilderSlot[]): RoutineSlot[] {
  return slots.map((slot) => ({
    ...slot,
    products: slot.products.map((product) => "kind" in product ? {
      ...product, category: slot.id, imageUrls: ["/assets/clearupbottle.webp"],
    } : {
      ...product, category: slot.id, labels: [], skinType: [], country: "", capacity: "",
      instructions: [], averageRating: 0, reviewCount: 0,
    }),
  }));
}

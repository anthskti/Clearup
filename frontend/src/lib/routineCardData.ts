import type { Currency } from "@/lib/region";
import { savedRoutineItemDetails } from "@/lib/savedRoutineItem";
import type { RoutineProductWithDetails } from "@/types/routine";

export type RoutineCardProduct = {
  name: string;
  brand: string;
  image: string | null;
  price: number | null;
};

export type RoutineCardData = {
  title: string;
  author: string | null;
  skinTypes: string[];
  currency: Currency;
  products: RoutineCardProduct[];
  am: RoutineCardProduct[];
  pm: RoutineCardProduct[];
  assignedCount: number;
  assignedTotal: number | null;
  total: number | null;
};

export const routineCardPalettes = { normal: "Normal", ink: "Ink" } as const;
export const routineCardLayouts = {
  full: "Full",
  compact: "Compact",
  products: "Products only",
  inventory: "No prices",
} as const;
export type RoutineCardPalette = keyof typeof routineCardPalettes;
export type RoutineCardLayout = keyof typeof routineCardLayouts;

export function usesRoutineCardPeriods(data: RoutineCardData, layout: RoutineCardLayout) {
  return data.assignedCount > 0 && (layout === "full" || layout === "compact");
}

export function buildRoutineCardData(
  routine: Pick<RoutineCardData, "title" | "author" | "skinTypes" | "currency">,
  items: RoutineProductWithDetails[],
  getPrice: (id: number) => number | null,
): RoutineCardData {
  const am: { order: number; product: RoutineCardProduct }[] = [];
  const pm: typeof am = [];
  let total: number | null = null;
  let assignedTotal: number | null = null;
  let assignedCount = 0;

  const products = items.map((item) => {
    const { name, brand, imageUrls } = savedRoutineItemDetails(item);
    const amount = getPrice(item.id);
    const price = amount !== null && Number.isFinite(amount) ? amount : null;
    const product = { name, brand, image: imageUrls[0] ?? null, price };
    if (price !== null) total = (total ?? 0) + price;
    if (item.amStepOrder != null) am.push({ order: item.amStepOrder, product });
    if (item.pmStepOrder != null) pm.push({ order: item.pmStepOrder, product });
    if (item.amStepOrder != null || item.pmStepOrder != null) {
      assignedCount++;
      if (price !== null) assignedTotal = (assignedTotal ?? 0) + price;
    }
    return product;
  });

  return {
    ...routine,
    products,
    am: am.sort((a, b) => a.order - b.order).map(({ product }) => product),
    pm: pm.sort((a, b) => a.order - b.order).map(({ product }) => product),
    assignedCount,
    assignedTotal,
    total,
  };
}

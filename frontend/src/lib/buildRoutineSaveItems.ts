import { savedRoutineItemKey, savedRoutineItemDetails } from "@/lib/savedRoutineItem";
import type {
  BuilderProductNoteEntry,
  RoutineNoteDisplay,
  RoutineProductInput,
  BuilderItemId,
  CustomBuilderProduct,
} from "@/types/builder";
import { MAX_BUILDER_PRODUCTS } from "@/types/builder";
import type { ProductCategory } from "@/types/product";
import type { RoutineProductWithDetails, TimeOfDay } from "@/types/routine";
import { hasOverLimitRoutineNote, ROUTINE_NOTE_LIMIT_ERROR } from "@/lib/routineNoteLength";
import { effectiveRoutineProductCategory } from "@/lib/routineProductCategory";

type GridSlot = {
  id: ProductCategory;
  products: Array<{ id: number; kind?: "catalog" } | CustomBuilderProduct>;
};

function categoryByProductFromGrid(
  routine: GridSlot[],
): Map<BuilderItemId, ProductCategory> {
  const map = new Map<BuilderItemId, ProductCategory>();
  for (const slot of routine) {
    for (const product of slot.products) {
      map.set(product.id, slot.id);
    }
  }
  return map;
}

// One API row per grid product; optional AM/PM notes on the same row.
export function buildRoutineSaveItems(
  routine: GridSlot[],
  noteEntries: BuilderProductNoteEntry[],
): RoutineProductInput[] {
  const notesByProduct = new Map(
    noteEntries.map((entry) => [entry.productId, entry]),
  );
  const gridCategory = categoryByProductFromGrid(routine);
  const items: RoutineProductInput[] = [];
  const seen = new Set<BuilderItemId>();

  for (const slot of routine) {
    for (const product of slot.products) {
      if (seen.has(product.id)) continue;
      seen.add(product.id);
      const entry = notesByProduct.get(product.id);
      const amText = entry?.amNote || null;
      const pmText = entry?.pmNote || null;
      const source = product.kind === "custom" ? {
        productId: null,
        customBrand: product.brand,
        customName: product.name,
        customPrice: product.price ?? null,
        customCurrency: product.currency ?? null,
      } : { productId: product.id };
      items.push({
        ...source,
        category: gridCategory.get(product.id) ?? slot.id,
        amNote: amText,
        pmNote: pmText,
        amStepOrder: entry?.amStepOrder ?? null,
        pmStepOrder: entry?.pmStepOrder ?? null,
      });
    }
  }

  return items;
}

// Client-side guard before POST /bulk — avoids empty create hitting the server.
export function assertRoutineSaveItemsValid(
  items: RoutineProductInput[],
): void {
  if (!items.length) {
    throw new Error("Add at least one product before saving your routine.");
  }
  if (items.some(hasOverLimitRoutineNote)) {
    throw new Error(ROUTINE_NOTE_LIMIT_ERROR);
  }
  if (items.length > MAX_BUILDER_PRODUCTS) {
    throw new Error(`Keep your routine to ${MAX_BUILDER_PRODUCTS} products or fewer before saving.`);
  }
}

function pushNoteFromRow(
  rows: RoutineNoteDisplay[],
  rp: RoutineProductWithDetails,
  timeOfDay: TimeOfDay,
  userNote: string,
  stepOrder: number,
): void {
  const details = savedRoutineItemDetails(rp);
  rows.push({
    productId: savedRoutineItemKey(rp),
    timeOfDay,
    stepOrder,
    userNote,
    productName: details.name,
    productBrand: details.brand,
    category: effectiveRoutineProductCategory(rp),
  });
}

// Expand flat junction rows into AM/PM note display entries.
export function hydrateRoutineProductNotesFromApi(
  products: RoutineProductWithDetails[],
): RoutineNoteDisplay[] {
  const rows: RoutineNoteDisplay[] = [];
  for (const rp of products) {
    if (rp.amStepOrder != null) {
      pushNoteFromRow(
        rows,
        rp,
        "AM",
        rp.amNote ?? "",
        rp.amStepOrder,
      );
    }
    if (rp.pmStepOrder != null) {
      pushNoteFromRow(
        rows,
        rp,
        "PM",
        rp.pmNote ?? "",
        rp.pmStepOrder,
      );
    }
  }
  return rows.sort((a, b) => {
    if (a.timeOfDay !== b.timeOfDay) return a.timeOfDay === "AM" ? -1 : 1;
    return a.stepOrder - b.stepOrder;
  });
}

export function hydrateProductNotesFromApi(
  products: RoutineProductWithDetails[],
): RoutineNoteDisplay[] {
  return hydrateRoutineProductNotesFromApi(products);
}

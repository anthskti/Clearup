import { savedRoutineItemDetails } from "@/lib/savedRoutineItem";
import { effectiveRoutineProductCategory } from "@/lib/routineProductCategory";
import type { StoredBuilderSlot } from "@/lib/slimBuilderRoutineStorage";
import { MAX_BUILDER_PRODUCTS, type BuilderProductNoteEntry } from "@/types/builder";
import type { RoutineWithProducts } from "@/types/routine";

export const BUILDER_DRAFT_KEYS = {
  routine: "builder-routine",
  notes: "builder-product-notes",
  tags: "builder-skin-type-tags",
  details: "builder-routine-details",
  pendingAdd: "pending-routine-add",
};

export function hasBuilderDraft() {
  return Object.values(BUILDER_DRAFT_KEYS).some((key) => localStorage.getItem(key) !== null);
}

export function copyRoutineToBuilder(routine: Pick<RoutineWithProducts, "name" | "description" | "skinTypeTags" | "products">) {
  const rows = routine.products ?? [];
  if (!rows.length) throw new Error("This routine has no products to copy.");
  if (rows.length > MAX_BUILDER_PRODUCTS) {
    throw new Error(`The builder can hold up to ${MAX_BUILDER_PRODUCTS} products.`);
  }

  const slots = new Map<StoredBuilderSlot["id"], StoredBuilderSlot>();
  const notes: BuilderProductNoteEntry[] = [];
  for (const row of rows) {
    const category = effectiveRoutineProductCategory(row);
    const { name, brand, imageUrls } = savedRoutineItemDetails(row);
    const product: StoredBuilderSlot["products"][number] = row.productId === null
      ? {
          id: `custom:${crypto.randomUUID()}`,
          kind: "custom",
          name,
          brand,
          price: row.customPrice,
          currency: row.customCurrency,
        }
      : { id: row.productId, name, brand, price: null, imageUrls: imageUrls.slice(0, 1) };

    const slot = slots.get(category) ?? { id: category, label: category, products: [] };
    slot.products.push(product);
    slots.set(category, slot);
    notes.push({
      productId: product.id,
      productName: name,
      productBrand: brand,
      category,
      amNote: row.amNote ?? "",
      pmNote: row.pmNote ?? "",
      amStepOrder: row.amStepOrder,
      pmStepOrder: row.pmStepOrder,
    });
  }

  const values = [
    [BUILDER_DRAFT_KEYS.routine, JSON.stringify([...slots.values()])],
    [BUILDER_DRAFT_KEYS.notes, JSON.stringify(notes)],
    [BUILDER_DRAFT_KEYS.tags, JSON.stringify(routine.skinTypeTags)],
    [BUILDER_DRAFT_KEYS.details, JSON.stringify({ name: routine.name, description: routine.description ?? "" })],
    [BUILDER_DRAFT_KEYS.pendingAdd, null],
  ] as const;
  const previous = values.map(([key]) => localStorage.getItem(key));
  let written = 0;
  try {
    for (const [key, value] of values) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      written++;
    }
  } catch (error) {
    // Restore completed writes if storage runs out of space midway through the copy.
    while (written > 0) {
      written--;
      const key = values[written][0];
      const value = previous[written];
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
    throw error;
  }
}

export function readBuilderDraftDetails(): { name?: string; description?: string } {
  try {
    return JSON.parse(localStorage.getItem(BUILDER_DRAFT_KEYS.details) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

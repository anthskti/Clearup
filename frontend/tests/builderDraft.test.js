import { expect, test } from "bun:test";
import { expandStoredRoutine, normalizeStoredSlots, slimRoutineForStorage } from "../src/lib/slimBuilderRoutineStorage";
import { assertRoutineSaveItemsValid, buildRoutineSaveItems, hydrateProductNotesFromApi } from "../src/lib/buildRoutineSaveItems";
import { summarizeBuilderProducts } from "../src/lib/builderPricing";

const custom = (id, price = null, currency = null) => ({
  id: `custom:${id}`, kind: "custom", name: "Cooling Balm", brand: "Test brand",
  category: "moisturizer", price, currency, imageUrls: ["/assets/clearupbottle.webp"],
});
const note = (productId, amNote, pmNote) => ({
  productId, productName: "Old display name", productBrand: "Test brand", category: "moisturizer",
  amNote, pmNote, amStepOrder: amNote ? 1 : null, pmStepOrder: pmNote ? 1 : null,
});

test("legacy catalog drafts and unpriced custom items survive a storage round trip", () => {
  const restored = expandStoredRoutine(normalizeStoredSlots([
    { id: "cleanser", label: "Cleanser", product: { id: 8, name: "Catalog cleanser", brand: "Brand", price: 16.95 } },
    { id: "moisturizer", label: "Moisturizer", products: [custom("first"), custom("second", 0, "CAD")] },
  ]));
  const again = expandStoredRoutine(normalizeStoredSlots(slimRoutineForStorage(restored)));
  expect(again[0].products[0]).toMatchObject({ id: 8, name: "Catalog cleanser", price: 16.95 });
  expect(again[1].products).toMatchObject([
    { id: "custom:first", kind: "custom", price: null, currency: null },
    { id: "custom:second", kind: "custom", price: 0, currency: "CAD" },
  ]);
});

test("malformed storage entries do not discard neighboring valid products", () => {
  const slots = normalizeStoredSlots([
    null, { id: "not-a-category", products: [custom("wrong-slot")] },
    { id: "moisturizer", products: [null, { id: "invalid" }, custom("valid"), { ...custom("bad-price"), price: "bad" }] },
    { id: "serum", products: "invalid" },
  ]);
  expect(slots[0].products).toHaveLength(2);
  expect(slots[0].products[0].id).toBe("custom:valid");
  expect(slots[0].products[1]).toMatchObject({ id: "custom:bad-price", kind: "custom", price: null, currency: null });
  expect(slots[1].products).toEqual([]);
});

test("mixed saves keep same-name custom items independent and attach notes by stable ID", () => {
  const first = { ...custom("first", 19.95, "CAD"), name: "Edited name", category: "other" };
  const items = buildRoutineSaveItems([
    { id: "cleanser", products: [{ id: 8 }] },
    { id: "other", products: [first, custom("second")] },
  ], [note(8, "Legacy AM", ""), note(first.id, "Custom AM", "Custom PM"), note("custom:second", "", "Second PM")]);
  expect(items[0]).toMatchObject({ productId: 8, amNote: "Legacy AM" });
  expect(items[1]).toMatchObject({
    productId: null, category: "other", customName: "Edited name", customPrice: 19.95,
    customCurrency: "CAD", amNote: "Custom AM", pmNote: "Custom PM",
  });
  expect(items[2]).toMatchObject({ productId: null, customName: "Cooling Balm", customPrice: null, pmNote: "Second PM" });
  expect(JSON.stringify(items)).not.toContain("custom:first");
});

test("totals include only matching-currency prices, preserve zero, and never change source values", () => {
  const products = [custom("cad", 19.95, "CAD"), custom("usd", 5, "USD"), custom("free", 0, "CAD"), custom("unknown")];
  expect(summarizeBuilderProducts(products, "CAD")).toEqual({ total: 19.95, priced: 2, userPriced: 2, missing: 2, otherCurrency: 1 });
  expect(summarizeBuilderProducts(products, "USD")).toEqual({ total: 5, priced: 1, userPriced: 1, missing: 3, otherCurrency: 2 });
  expect(products[0]).toMatchObject({ price: 19.95, currency: "CAD" });
});

test("save guards reject empty and oversized drafts", () => {
  expect(() => assertRoutineSaveItemsValid([])).toThrow("Add at least one");
  expect(() => assertRoutineSaveItemsValid(Array.from({ length: 21 }, () => ({ productId: 8, category: "cleanser" })))).toThrow("20 products");
});


test("saved same-name custom items retain independent AM/PM identities", () => {
  const rows = [21, 22].map(id => ({ id, productId: null, customName: "Balm", customBrand: "Brand", category: "other", amNote: `AM ${id}`, amStepOrder: id - 20, pmNote: "", pmStepOrder: 1 }));
  const notes = hydrateProductNotesFromApi(rows);
  expect(notes.filter(note => note.timeOfDay === "AM").map(note => [note.productId, note.userNote])).toEqual([["custom:21", "AM 21"], ["custom:22", "AM 22"]]);
  expect(notes.filter(note => note.timeOfDay === "PM")).toHaveLength(2);
});

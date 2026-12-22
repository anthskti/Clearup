// Routine payload validation stays database-free.
import { expect, test } from "bun:test";
import { parseRoutineProductItems } from "../src/lib/routineProductItems";

const custom = { customBrand: " Skin 1004 ", customName: " Cooling Balm ", category: "moisturizer" };

test("mixed items preserve custom identity, trim names, and merge only repeated catalog IDs", () => {
  const items = parseRoutineProductItems([
    { productId: 7, category: "serum", amNote: "Morning" },
    custom,
    { productId: 7, category: "serum", pmNote: "Night" },
    custom,
  ]);
  expect(items).toHaveLength(3);
  expect(items[0]).toMatchObject({ productId: 7, amNote: "Morning", amStepOrder: null, pmNote: "Night", pmStepOrder: null, customName: null });
  expect(items[1]).toMatchObject({ productId: null, customBrand: "Skin 1004", customName: "Cooling Balm", customPrice: null, customCurrency: null });
  expect(items[2]).toEqual(items[1]);
});

test("custom items preserve the entered price, currency, and AM/PM assignment", () => {
  const [item] = parseRoutineProductItems([{
    ...custom, customPrice: 19.95, customCurrency: "USD",
    amStepOrder: 1, pmNote: "Use sparingly", pmStepOrder: 1,
  }]);
  expect(item).toMatchObject({ customPrice: 19.95, customCurrency: "USD", amStepOrder: 1, amNote: null, pmNote: "Use sparingly", pmStepOrder: 1 });
});

test("bulk copy preserves unassigned notes beside existing AM and PM steps", () => {
  const items = parseRoutineProductItems([
    { productId: 7, category: "serum", amNote: "Morning", amStepOrder: 1, pmNote: "Unassigned", pmStepOrder: null },
    { ...custom, amNote: "Unassigned", amStepOrder: null, pmNote: "Night", pmStepOrder: 1 },
  ], { fieldName: "items" });

  expect(items[0]).toMatchObject({ amStepOrder: 1, pmNote: "Unassigned", pmStepOrder: null });
  expect(items[1]).toMatchObject({ amNote: "Unassigned", amStepOrder: null, pmStepOrder: 1 });
});

test("bulk save preserves a 200-character note and counts trailing spaces toward the limit", () => {
  const amNote = "x".repeat(199) + " ";
  expect(parseRoutineProductItems([{ ...custom, amNote }])[0].amNote).toBe(amNote);
  expect(() => parseRoutineProductItems([{ ...custom, amNote: amNote + " " }])).toThrow("at most 200");
});

test.each([
  ["blank brand", { ...custom, customBrand: " " }],
  ["long name", { ...custom, customName: "a".repeat(256) }],
  ["mixed catalog and custom fields", { ...custom, productId: 7 }],
  ["invalid category", { ...custom, category: "invalid" }],
  ["non-numeric price", { ...custom, customPrice: "19.95", customCurrency: "CAD" }],
  ["negative price", { ...custom, customPrice: -1, customCurrency: "CAD" }],
  ["three decimal places", { ...custom, customPrice: 19.955, customCurrency: "CAD" }],
  ["price without currency", { ...custom, customPrice: 19.95 }],
  ["currency without price", { ...custom, customCurrency: "CAD" }],
  ["unsupported currency", { ...custom, customPrice: 19.95, customCurrency: "EUR" }],
  ["nonfinite price", { ...custom, customPrice: Infinity, customCurrency: "CAD" }],
  ["price exceeding storage limit", { ...custom, customPrice: 100000000, customCurrency: "CAD" }],
  ["retired custom link", { ...custom, customUrl: "https://example.com/product" }],
  ["fractional catalog ID", { productId: 1.5, category: "serum" }],
  ["malformed catalog ID", { productId: "7oops", category: "serum" }],
])("rejects %s", (_label, item) => {
  expect(() => parseRoutineProductItems([item])).toThrow();
});

test("the 20-item limit includes custom and catalog items together", () => {
  const items = [{ productId: 7, category: "serum" }, ...Array.from({ length: 19 }, () => custom)];
  expect(parseRoutineProductItems(items)).toHaveLength(20);
  expect(() => parseRoutineProductItems([...items, custom])).toThrow("max 20");
});

test("zero is a known price rather than an omitted price", () => {
  const [item] = parseRoutineProductItems([{ ...custom, customPrice: 0, customCurrency: "CAD" }]);
  expect(item).toMatchObject({ customPrice: 0, customCurrency: "CAD" });
});

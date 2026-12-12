// ------ Routine price summaries ------
// What: totals the cheapest available offers for each routine.
// Happy: repeated products across routines each contribute to their own total.
// Missing / bad: absent products and null prices count as missing, not zero-priced offers.
// Empty: a routine without products has a zero total and no missing prices.
// ------------------------------------------------------------
import { expect, test } from "bun:test";
import { summarizeRoutinePrices } from "../src/lib/routinePricing";

test("summarizes complete, partial, unpriced, and empty routines", () => {
  const item = (id) => ({ product: { id } });
  const routines = [
    { id: 1, products: [item(1), item(2)] },
    { id: 2, products: [item(1), item(3), {}] },
    { id: 3, products: [item(3)] },
    { id: 4 },
  ];
  const offers = { 1: [{ price: 20 }, { price: 10 }], 2: [{ price: 5 }], 3: [{ price: null }] };
  expect(summarizeRoutinePrices(routines, offers)).toEqual({
    1: { total: 15, priced: 2, missing: 0 },
    2: { total: 10, priced: 1, missing: 2 },
    3: { total: 0, priced: 0, missing: 1 },
    4: { total: 0, priced: 0, missing: 0 },
  });
});


test("custom prices count only in their currency, including zero", () => {
  const routines = [{ id: 1, products: [
    { productId: null, customPrice: 12, customCurrency: "CAD" },
    { productId: null, customPrice: 0, customCurrency: "CAD" },
    { productId: null, customPrice: 5, customCurrency: "USD" },
    { productId: null, customPrice: null, customCurrency: null },
  ] }];
  expect(summarizeRoutinePrices(routines, {}, "CA")[1]).toEqual({ total: 12, priced: 2, missing: 2 });
  expect(summarizeRoutinePrices(routines, {}, "US")[1]).toEqual({ total: 5, priced: 1, missing: 3 });
});

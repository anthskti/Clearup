import { expect, test } from "bun:test";
import { buildRoutineCardData } from "../src/lib/routineCardData";

const routine = { title: "A routine", author: "Lee", skinTypes: [], currency: "CAD" };

test("keeps AM and PM order while counting a shared product only once in the total", () => {
  const item = (id, name, amStepOrder, pmStepOrder) => ({
    id, productId: id, product: { name, brand: "Brand" }, amStepOrder, pmStepOrder,
  });
  const products = [
    item(1, "Both", 2, 1),
    item(2, "Morning", 1, null),
    item(3, "Unassigned", null, null),
  ];
  const data = buildRoutineCardData(routine, products, (id) => ({ 1: 12, 2: 3, 3: 7 })[id]);

  expect(data.products.map(({ name }) => name)).toEqual(["Both", "Morning", "Unassigned"]);
  expect(data.am.map(({ name }) => name)).toEqual(["Morning", "Both"]);
  expect(data.pm.map(({ name }) => name)).toEqual(["Both"]);
  expect(data.assignedCount).toBe(2);
  expect(data.assignedTotal).toBe(15);
  expect(data.total).toBe(22);
});

test("preserves separate saved custom products and distinguishes zero from a missing price", () => {
  const items = [1, 2].map((id) => ({
    id, productId: null, customName: "Face cream", customBrand: "", amStepOrder: null, pmStepOrder: null,
  }));
  const data = buildRoutineCardData(routine, items, (id) => id === 1 ? 0 : null);
  expect(data.products).toEqual([
    { name: "Face cream", brand: "", image: "/assets/clearupbottle.webp", price: 0 },
    { name: "Face cream", brand: "", image: "/assets/clearupbottle.webp", price: null },
  ]);
  expect(data.total).toBe(0);
  expect(buildRoutineCardData(routine, items, () => null).total).toBeNull();
});

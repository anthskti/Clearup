// ------ Catalog price filtering ------
// What: executes the catalog's real price CTE against an in-memory SQL database.
// Happy: compare each product's cheapest regional offer with the selected bounds.
// Missing / bad: null, absent, and unclassified offers never satisfy price bounds;
// inactive or invalid bounds leave unpriced products eligible for other filters.
// Edge: another region, tied offers, and a more expensive offer cannot alter eligibility.
// No external database, network requests, or environment configuration are needed.
// ------------------------------------------------------------
import { Database } from "bun:sqlite";
import { afterAll, expect, test } from "bun:test";
import { buildProductPriceCondition } from "../src/lib/productPriceQuery";

const db = new Database(":memory:");
db.exec(`
  CREATE TABLE products (id INTEGER PRIMARY KEY, category TEXT, brand TEXT);
  CREATE TABLE product_merchants ("productId" INTEGER, region TEXT, price REAL);
  INSERT INTO products VALUES
    (1, 'serum', 'A'), (2, 'serum', 'A'), (3, 'toner', 'B'),
    (4, 'serum', 'A'), (5, 'serum', 'A'), (6, 'serum', 'A');
  INSERT INTO product_merchants VALUES
    (1, 'CA', 10), (1, 'CA', 25), (1, 'CA', 10), (1, 'US', 30),
    (2, 'CA', 20), (2, 'US', 5), (3, 'CA', 15),
    (4, 'CA', NULL), (5, NULL, 10);
`);
afterAll(() => db.close());

function matchingIds(filters, extra = "") {
  const condition = buildProductPriceCondition(filters) ?? "1 = 1";
  return db.query(`SELECT id FROM products AS "Product" WHERE ${condition} ${extra} ORDER BY id`).all().map(({ id }) => id);
}

// ------ Happy and edge paths: filter the minimum, not any matching offer ------
test("a higher-priced offer cannot make a cheap product satisfy the minimum", () => {
  expect(matchingIds({ region: "CA", minPrice: 15, maxPrice: 25 })).toEqual([2, 3]);
});

test("maximum bounds include their boundary and ties never duplicate a product", () => {
  expect(matchingIds({ region: "CA", maxPrice: 15 })).toEqual([1, 3]);
});

test("markets stay isolated and an omitted region defaults to Canada", () => {
  expect(matchingIds({ region: "US", maxPrice: 15 })).toEqual([2]);
  expect(matchingIds({ maxPrice: 15 })).toEqual([1, 3]);
});

test("other product filters combine with the price CTE", () => {
  expect(matchingIds({ region: "CA", maxPrice: 15 }, "AND category = 'serum' AND brand = 'A'")).toEqual([1]);
});

// ------ Missing and bad paths: active bounds only ------
test("null, unclassified, or missing offers cannot satisfy a price filter", () => {
  expect(matchingIds({ region: "CA", maxPrice: 100 })).toEqual([1, 2, 3]);
  expect(matchingIds({ region: "CA", maxPrice: 0 })).toEqual([]);
  expect(matchingIds({ region: "CA", minPrice: 30, maxPrice: 10 })).toEqual([]);
});

test.each([{}, { minPrice: 0 }, { minPrice: -1 }, { minPrice: NaN, maxPrice: Infinity }, { maxPrice: -1 }])(
  "inactive bounds do not remove unpriced products: %j", (filters) => {
    expect(buildProductPriceCondition(filters)).toBeUndefined();
    expect(matchingIds(filters)).toEqual([1, 2, 3, 4, 5, 6]);
  },
);

test("runtime-invalid region input cannot enter SQL", () => {
  expect(matchingIds({ region: "US' OR 1=1 --", maxPrice: 15 })).toEqual([1, 3]);
});

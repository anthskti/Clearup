// ------ Product import pipeline ------
// What: runs CSV rows through the import service with fake repositories (no database).
// Happy path: save a product and offer, default to CAD, accept explicit USD, and reimport metadata.
// Bad-input path: reject malformed prices; invalid markets keep the product but skip its offer.
// Missing-price path: -1 keeps the retailer URL with a null price; blank prices create no offer.
// Failure path: an offer write error reports partial success and retains the saved product.
// ------

import { beforeEach, describe, expect, mock, test } from "bun:test";

const product = { getDataValue: (key) => ({ id: 11, name: "Test serum", brand: "Test brand" })[key] };
const merchant = { getDataValue: () => 7 };
const products = {
  findModelByNameAndBrand: mock(),
  findModelById: mock(),
  createImportedProduct: mock(),
  updateImportedProduct: mock(),
};
const merchants = { findModelByName: mock() };
const offers = { upsertImportedOffer: mock(), refreshImportedPrice: mock() };
const routineProducts = { updateCategoryForProduct: mock() };

// Replace the repository boundary before importing the service: no database,
// credentials, model initialization, or external services are needed.
mock.module("../src/repositories/ProductRepository", () => ({ ProductRepository: class { constructor() { return products; } } }));
mock.module("../src/repositories/MerchantRepository", () => ({ MerchantRepository: class { constructor() { return merchants; } } }));
mock.module("../src/repositories/ProductMerchantRepository", () => ({ ProductMerchantRepository: class { constructor() { return offers; } } }));
mock.module("../src/repositories/RoutineProductRepository", () => ({ RoutineProductRepository: class { constructor() { return routineProducts; } } }));
const { ProductImportService } = await import("../src/services/ProductImportService");

function csv({ price = "12.50", region, currency, url = "https://www.yesstyle.com/test", merchantName = "YesStyle" } = {}) {
  const header = ["name", "brand", "category", "skinTypeSource", "price", "url", "merchant"];
  const row = ["Test serum", "Test brand", "serum", "inferred", price, url, merchantName];
  if (region !== undefined || currency !== undefined) {
    header.push("region", "currency");
    row.push(region ?? "", currency ?? "");
  }
  return `${header.join(",")}\n${row.join(",")}`;
}

beforeEach(() => {
  for (const repository of [products, merchants, offers, routineProducts]) {
    for (const fn of Object.values(repository)) fn.mockReset();
  }
  products.findModelByNameAndBrand.mockResolvedValue(null);
  products.createImportedProduct.mockResolvedValue(product);
  products.findModelById.mockResolvedValue(product);
  merchants.findModelByName.mockResolvedValue(merchant);
  offers.upsertImportedOffer.mockResolvedValue(true);
  offers.refreshImportedPrice.mockResolvedValue(true);
});

describe("product CSV import", () => {
  // ------ Happy path: create a Canadian product and offer ------
  test("creates a product and a CAD offer when market columns are absent", async () => {
    const result = await new ProductImportService().importProductsCsv(csv());
    expect(result.ok).toBe(true);
    expect(result.totals.created).toBe(1);
    expect(products.createImportedProduct).toHaveBeenCalledWith(expect.objectContaining({ price: 12.5 }));
    expect(offers.upsertImportedOffer).toHaveBeenCalledWith(expect.objectContaining({ productId: 11, merchantId: 7, region: "CA", price: 12.5 }));
  });

  // ------ Missing prices: retain honest availability information ------
  test("keeps a retailer URL but stores the -1 sentinel as a null offer price", async () => {
    const result = await new ProductImportService().importProductsCsv(csv({ price: "-1" }));
    expect(result.ok).toBe(true);
    expect(offers.upsertImportedOffer).toHaveBeenCalledWith(expect.objectContaining({ price: null, website: "https://www.yesstyle.com/test" }));
  });

  test("a missing price saves the catalog product without inventing an offer", async () => {
    const result = await new ProductImportService().importProductsCsv(csv({ price: "" }));
    expect(result.totals.created).toBe(1);
    expect(offers.upsertImportedOffer).not.toHaveBeenCalled();
  });

  // ------ Bad input: reject malformed amounts before writing ------
  test("malformed prices do not write products or offers", async () => {
    const result = await new ProductImportService().importProductsCsv(csv({ price: "unknown" }));
    expect(result.ok).toBe(false);
    expect(result.totals.skipped).toBe(1);
    expect(products.createImportedProduct).not.toHaveBeenCalled();
    expect(offers.upsertImportedOffer).not.toHaveBeenCalled();
  });

  // ------ Happy path: honor an explicit US market ------
  test("an explicit US market creates a USD offer", async () => {
    const result = await new ProductImportService().importProductsCsv(csv({ region: "US", currency: "USD", price: "USD 15.25" }));
    expect(result.ok).toBe(true);
    expect(offers.upsertImportedOffer).toHaveBeenCalledWith(expect.objectContaining({ region: "US", price: 15.25 }));
  });

  // ------ Bad input: retain products while rejecting invalid offers ------
  test.each([
    ["currency without region", { currency: "USD" }],
    ["mismatched currency", { region: "CA", currency: "USD" }],
    ["wrong price prefix", { region: "CA", currency: "CAD", price: "USD 12.50" }],
    ["Amazon domain mismatch", { region: "US", currency: "USD", url: "https://www.amazon.ca/test" }],
  ])("%s preserves the product and reports a partial failure", async (_name, input) => {
    const result = await new ProductImportService().importProductsCsv(csv(input));
    expect(result.ok).toBe(false);
    expect(result.totals.created).toBe(1);
    expect(result.totals.partialSuccess).toBe(1);
    expect(offers.upsertImportedOffer).not.toHaveBeenCalled();
  });

  // ------ Happy path: reimport metadata without overwriting prices ------
  test("reimporting metadata preserves the existing product and offer prices", async () => {
    products.findModelByNameAndBrand.mockResolvedValue(product);
    const result = await new ProductImportService().importProductsCsv(csv({ price: "99.99" }));
    expect(result.totals.updated).toBe(1);
    expect(products.createImportedProduct).not.toHaveBeenCalled();
    expect(products.updateImportedProduct.mock.calls[0][1]).not.toHaveProperty("price");
    expect(offers.upsertImportedOffer).toHaveBeenCalledWith(expect.objectContaining({ preserveExistingPrice: true }));
  });

  // ------ Failed write: report the saved product as partial success ------
  test("an offer write failure reports partial success instead of losing the saved product", async () => {
    offers.upsertImportedOffer.mockRejectedValue(new Error("Offer write failed"));
    const result = await new ProductImportService().importProductsCsv(csv());
    expect(result.ok).toBe(false);
    expect(result.totals.created).toBe(1);
    expect(result.totals.partialSuccess).toBe(1);
    expect(result.errors).toContainEqual(expect.objectContaining({ outcome: "partial_success", stage: "merchant_offer" }));
  });
});

// ------ Region-only CSV paths: derive units without weakening validation ------
test.each([["CA", "CAD"], ["US", "USD"]])("product initialization stores only the %s region", async (region, currency) => {
  const result = await new ProductImportService().importProductsCsv(csv({ region }));
  expect(result.ok).toBe(true);
  expect(offers.upsertImportedOffer).toHaveBeenCalledWith(expect.objectContaining({ region }));
});

function marketCsv(kind, { region = "US", currency, price = "USD 12.50", website = "https://www.yesstyle.com/test", merchantName = "YesStyle" } = {}) {
  const data = kind === "offers"
    ? { productId: "11", brand: "Test brand", name: "Test serum", merchant: merchantName, website, price, status: "matched" }
    : { brand: "Test brand", name: "Test serum", price, merchant: merchantName, stock: "true" };
  if (region !== undefined) data.region = region;
  if (currency !== undefined) data.currency = currency;
  return `${Object.keys(data).join(",")}\n${Object.values(data).join(",")}`;
}

for (const kind of ["offers", "prices"]) {
  const run = (csv) => kind === "offers"
    ? new ProductImportService().importMerchantOffersCsv(csv)
    : new ProductImportService().importPriceUpdatesCsv(csv);
  const write = () => kind === "offers" ? offers.upsertImportedOffer : offers.refreshImportedPrice;

  test(`${kind} imports accept region-only rows and persist only their region`, async () => {
    products.findModelByNameAndBrand.mockResolvedValue(product);
    const result = await run(marketCsv(kind));
    expect(result.ok).toBe(true);
    expect(write()).toHaveBeenCalledWith(expect.objectContaining({ region: "US", price: 12.5 }));
    expect(write().mock.calls[0][0]).not.toHaveProperty("currency");
  });

  test.each([
    ["currency mismatch", { currency: "CAD" }],
    ["price prefix mismatch", { price: "CAD 12.50" }],
    ["unsupported region", { region: "UK" }],
    ["blank region", { region: "" }],
  ])(`${kind} imports reject %s before writing`, async (_name, input) => {
    const result = await run(marketCsv(kind, input));
    expect(result.ok).toBe(false);
    expect(write()).not.toHaveBeenCalled();
  });

  test(`${kind} imports require the region column`, async () => {
    const [header, row] = marketCsv(kind).split("\n");
    const withoutRegion = `${header.split(",").slice(0, -1).join(",")}\n${row.split(",").slice(0, -1).join(",")}`;
    const result = await run(withoutRegion);
    expect(result.ok).toBe(false);
    expect(write()).not.toHaveBeenCalled();
  });

  test(`${kind} imports still accept matching optional CSV currency columns`, async () => {
    products.findModelByNameAndBrand.mockResolvedValue(product);
    const result = await run(marketCsv(kind, { currency: "USD" }));
    expect(result.ok).toBe(true);
  });
}

// ------ Amazon markets: the same rule protects each CSV entry path ------
test("product initialization rejects a conflicting Amazon alias even with a non-Amazon URL", async () => {
  const result = await new ProductImportService().importProductsCsv(csv({ region: "US", merchantName: "Amazon.ca" }));
  expect(result.totals.partialSuccess).toBe(1);
  expect(offers.upsertImportedOffer).not.toHaveBeenCalled();
});

for (const kind of ["offers", "prices"]) {
  const run = (input) => kind === "offers"
    ? new ProductImportService().importMerchantOffersCsv(input)
    : new ProductImportService().importPriceUpdatesCsv(input);
  const write = () => kind === "offers" ? offers.upsertImportedOffer : offers.refreshImportedPrice;

  test(`${kind} imports reject a known Amazon alias for the wrong region`, async () => {
    products.findModelByNameAndBrand.mockResolvedValue(product);
    const result = await run(marketCsv(kind, { merchantName: "Amazon.ca" }));
    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual(expect.objectContaining({ message: expect.stringContaining("Amazon domain does not match region") }));
    expect(write()).not.toHaveBeenCalled();
  });

  test(`${kind} imports normalize a matching Amazon alias before looking up the merchant`, async () => {
    products.findModelByNameAndBrand.mockResolvedValue(product);
    const result = await run(marketCsv(kind, { merchantName: "Amazon.com" }));
    expect(result.ok).toBe(true);
    expect(merchants.findModelByName).toHaveBeenCalledWith("Amazon");
    expect(write()).toHaveBeenCalled();
  });
}

test("offer imports reject a conflicting Amazon subdomain even with a generic merchant name", async () => {
  const result = await new ProductImportService().importMerchantOffersCsv(marketCsv("offers", { website: "https://www.amazon.ca/product" }));
  expect(result.ok).toBe(false);
  expect(result.errors).toContainEqual(expect.objectContaining({ message: expect.stringContaining("Amazon domain does not match region") }));
  expect(offers.upsertImportedOffer).not.toHaveBeenCalled();
});

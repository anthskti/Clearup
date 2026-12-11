// ------ Amazon offer markets ------
// What: checks known Amazon URLs and CSV merchant aliases against an offer region.
// Happy: matching domains/subdomains and aliases remain valid and normalize to Amazon.
// Bad: known domains or aliases for another market are rejected.
// Missing / other: malformed URLs, other merchants, and lookalike domains keep existing behavior.
// Failure: manual offer validation throws a recognizable error for the controller's 400 response.
// ------------------------------------------------------------
import { expect, test } from "bun:test";
import {
  merchantRegionMismatch,
  normalizeAmazonMerchant,
  validateMerchantRegion,
  MerchantRegionMismatchError,
} from "../src/lib/merchantRegion";

test.each([
  ["https://amazon.ca/product", "CA"],
  ["https://www.amazon.ca/product", "CA"],
  ["https://shop.www.amazon.com/product", "US"],
  ["https://WWW.AMAZON.COM/product", "US"],
])("accepts matching Amazon URL %s in %s", (website, region) => {
  expect(merchantRegionMismatch(website, region)).toBe(false);
  expect(() => validateMerchantRegion(website, region)).not.toThrow();
});

test.each([
  ["https://amazon.ca/product", "US"],
  ["https://www.amazon.com/product", "CA"],
])("rejects mismatched Amazon URL %s in %s", (website, region) => {
  expect(merchantRegionMismatch(website, region)).toBe(true);
  expect(() => validateMerchantRegion(website, region)).toThrow(MerchantRegionMismatchError);
});

test.each([
  undefined,
  "not a URL",
  "https://yesstyle.com/product",
  "https://amazon.ca.example.org/product",
  "https://notamazon.ca/product",
  "https://example.org/amazon.ca/product",
])("does not expand validation to other or malformed URL %j", (website) => {
  expect(merchantRegionMismatch(website, "US")).toBe(false);
});

test.each([["Amazon.ca", "CA", "US"], [" AMAZON.COM ", "US", "CA"]])(
  "validates CSV alias %s independently of the website", (alias, matchingRegion, wrongRegion) => {
    expect(normalizeAmazonMerchant(alias)).toBe("Amazon");
    expect(merchantRegionMismatch(undefined, matchingRegion, alias)).toBe(false);
    expect(merchantRegionMismatch("https://example.org/product", wrongRegion, alias)).toBe(true);
  },
);

test("neither a matching alias nor a matching URL hides conflicting market information", () => {
  expect(merchantRegionMismatch("https://amazon.com/product", "CA", "Amazon.ca")).toBe(true);
  expect(merchantRegionMismatch("https://amazon.ca/product", "CA", "Amazon.com")).toBe(true);
  expect(normalizeAmazonMerchant("YesStyle")).toBe("YesStyle");
  expect(normalizeAmazonMerchant("toString")).toBe("toString");
});

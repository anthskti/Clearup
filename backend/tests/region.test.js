// ------ Shopping region validation ------
// What: validates API region input without a database.
// Happy: supported regions resolve to their configured currencies.
// Missing: omitted input defaults to Canada.
// Bad / failed: unsupported, malformed, and inherited object keys are rejected.
// ------------------------------------------------------------
import { expect, test } from "bun:test";
import { REGION_CONFIG, DEFAULT_REGION, currencyForRegion, isRegion, parseRegionQuery, parseOfferRegion } from "../src/lib/region";

test("omitted query region defaults to Canada", () => {
  expect(DEFAULT_REGION).toBe("CA");
  expect(parseRegionQuery(undefined)).toBe("CA");
});

test.each(Object.entries(REGION_CONFIG))("accepts %s and its configured currency", (region, config) => {
  expect(parseRegionQuery(region)).toBe(region);
  expect(currencyForRegion(region)).toBe(config.currency);
});

test.each(["UK", "ca", "", null, ["CA", "US"], { region: "CA" }, "toString", "__proto__"].map((value) => [value]))(
  "rejects invalid query region %j",
  (value) => {
    expect(isRegion(value)).toBe(false);
    expect(parseRegionQuery(value)).toBeUndefined();
  },
);

// ------ Offer regions: validate optional CSV currency without storing it ------
test.each([["CA", "CAD"], ["US", "USD"]])("keeps %s as the only offer field while validating CSV currency", (region, currency) => {
  expect(parseOfferRegion(region)).toEqual({ region });
  expect(parseOfferRegion(region, currency)).toEqual({ region });
});

test.each([
  ["CA", "USD"], ["US", "CAD"], ["CA", null], ["CA", 123],
  ["CA", ["CAD"]], ["CA", {}], ["CA", ""], ["UK", undefined], [undefined, "CAD"],
])("rejects invalid offer market %j / %j", (region, currency) => {
  expect(parseOfferRegion(region, currency)).toBeUndefined();
});

// ------ Shopping region preferences ------
// What: resolves browser preferences and builds region choices from configuration.
// Happy: supported preferences keep their region and currency.
// Missing / bad: missing or invalid preferences fall back to Canada.
// Failed: inherited object keys cannot become shopping regions.
// ------------------------------------------------------------
import { expect, test } from "bun:test";
import { REGION_CONFIG, REGIONS, currencyForRegion, isRegion, parseRegion } from "../src/lib/region";

test.each(Object.entries(REGION_CONFIG))("keeps supported preference %s", (region, config) => {
  expect(parseRegion(region)).toBe(region);
  expect(currencyForRegion(region)).toBe(config.currency);
  expect(REGIONS).toContainEqual({ region, ...config });
});

test.each([undefined, null, "", "UK", "ca", "toString", "__proto__"])(
  "falls back to Canada for preference %j",
  (value) => {
    expect(isRegion(value)).toBe(false);
    expect(parseRegion(value)).toBe("CA");
  },
);

// ------ Offer price parsing ------
// What: converts a CSV price into a usable amount, a missing price, or invalid input.
// Happy path: plain amounts and matching CAD/USD prefixes become numbers.
// Bad-input path: blank, zero, excess decimals, and wrong-currency prefixes are invalid.
// Missing-price path: the scraper's -1 sentinel becomes null.
// Failure path: no external calls; invalid input returns undefined instead of throwing.
// ------

import { expect, test } from "bun:test";
import { parseOfferPrice } from "../src/lib/csvProductImport";

test.each([
  ["12.50", "CAD", 12.5],
  ["CA$12.50", "CAD", 12.5],
  ["USD 12.50", "USD", 12.5],
  ["-1", "CAD", null],
  ["", "CAD", undefined],
  ["0", "CAD", undefined],
  ["12.345", "CAD", undefined],
  ["USD 12.50", "CAD", undefined],
])("offer price %j in %s parses to %j", (input, currency, expected) => {
  expect(parseOfferPrice(input, currency)).toBe(expected);
});

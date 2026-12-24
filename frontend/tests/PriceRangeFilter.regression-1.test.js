import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PriceRangeFilter from "../src/components/filters/PriceRangeFilter";

// Regression: ISSUE-001 — the maximum-price suffix must not be editable text.
// Found by /qa on 2026-12-24.
// Report: .gstack/qa-reports/run-20261224T220357Z/qa-report-routine-price-2026-12-24.md
test("the maximum price input is numeric while the range summary explains the open upper limit", () => {
  const html = renderToStaticMarkup(createElement(PriceRangeFilter, {
    idPrefix: "price",
    title: "Routine total",
    value: [0, 300],
    sliderMax: 300,
    onChange: () => {},
  }));
  const maximumInput = html.match(/<input\b[^>]*\bid="price-to"[^>]*>/)?.[0];

  expect(maximumInput).toContain('value="300"');
  expect(html).toContain("$0 – $300+");
});

// ------ Merchant price selection ------
// What: chooses the lowest usable price from the supplied retailer offers.
// Happy path: select the cheapest offer without changing the original offer order.
// Bad-input path: ignore null, NaN, and Infinity when a valid price is available.
// Missing-price path: empty or entirely unpriced offers return null, never a made-up zero.
// Failure path: no fetch or database calls are involved in this topic.
// ------

import { describe, expect, test } from "bun:test";
import { pickLowestPriceOffer } from "../src/lib/products";

const offer = (id, price) => ({ id, productId: 1, merchantId: id, price, website: `https://example.com/${id}` });

describe("merchant price selection", () => {
  test("selects the cheapest offer even when retailers arrive out of order", () => {
    const offers = [offer(1, 25), offer(2, 10), offer(3, 18)];
    expect(pickLowestPriceOffer(offers)?.id).toBe(2);
    expect(offers.map((item) => item.id)).toEqual([1, 2, 3]);
  });

  test("ignores missing and nonfinite prices instead of treating them as zero", () => {
    expect(pickLowestPriceOffer([offer(1, null), offer(2, NaN), offer(3, Infinity), offer(4, 15)])?.price).toBe(15);
  });

  test("returns no price when no retailer has a usable offer", () => {
    expect(pickLowestPriceOffer([])).toBeNull();
    expect(pickLowestPriceOffer([offer(1, null)])).toBeNull();
  });
});

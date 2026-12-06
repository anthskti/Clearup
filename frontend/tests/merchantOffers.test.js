// ------ Merchant offer fetching ------
// What: exercises the shared browser offer fetcher with fake responses and a controlled clock.
// Happy path: fetch and reuse offers independently for Canada and the US.
// Bad-response path: a 503 produces failed IDs instead of a cached empty offer list.
// Failure/recovery path: manual retry succeeds; a 429 blocks requests until Retry-After expires.
// Cancellation path: cancelled routine loads resolve quietly, ignore late responses, and stay retryable.
// No real HTTP requests or database writes occur.
// ------

import { afterAll, afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { loadRoutinePrices } from "../src/lib/routinePricing";
import { getCatalogMerchantOffersByProductIds } from "../src/lib/catalogMerchantOffers";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalFetch = globalThis.fetch;
let now = Date.now();
let clock;
Object.defineProperty(globalThis, "window", { configurable: true, value: {} });

function response(id, region) {
  return Response.json({ [id]: [{ id, productId: id, merchantId: 1, website: "https://example.com/product", price: region === "CA" ? 20 : 15, region, currency: region === "CA" ? "CAD" : "USD" }] });
}

// Advance between cases so an earlier cooldown cannot affect another test.
beforeEach(() => {
  now += 60_000;
  clock = spyOn(Date, "now").mockReturnValue(now);
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  mock.restore();
});

// Restore globals after this file, without changing app code to expose cache resets.
afterAll(() => {
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else delete globalThis.window;
});

// ------ Happy path: separate market caches ------
test("Canadian and US offers use separate caches", async () => {
  const fetch = mock(async (url) => response(900001, new URL(url).searchParams.get("region")));
  globalThis.fetch = fetch;
  const ca = await getCatalogMerchantOffersByProductIds([900001], undefined, "CA");
  const us = await getCatalogMerchantOffersByProductIds([900001], undefined, "US");
  const cached = await getCatalogMerchantOffersByProductIds([900001], undefined, "CA");
  expect(ca.offers[900001][0].price).toBe(20);
  expect(us.offers[900001][0].price).toBe(15);
  expect(cached.offers[900001][0].price).toBe(20);
  expect(fetch).toHaveBeenCalledTimes(2);
});

// ------ Failed request: preserve the ability to retry ------
test("failed requests remain retryable rather than being cached as empty offers", async () => {
  globalThis.fetch = mock(async () => new Response("{}", { status: 503 }));
  const failed = await getCatalogMerchantOffersByProductIds([900002], undefined, "CA");
  expect(failed.error?.status).toBe(503);
  expect(failed.failedIds).toEqual([900002]);
  expect(failed.offers[900002]).toBeUndefined();
  globalThis.fetch = mock(async () => response(900002, "CA"));
  const retried = await getCatalogMerchantOffersByProductIds([900002], undefined, "CA");
  expect(retried.error).toBeNull();
  expect(retried.offers[900002][0].price).toBe(20);
});

// ------ Rate limit: wait for the cooldown, then recover ------
test("rate limiting blocks new requests until Retry-After expires", async () => {
  const fetch = mock(async () => new Response("{}", { status: 429, headers: { "Retry-After": "5" } }));
  globalThis.fetch = fetch;
  const limited = await getCatalogMerchantOffersByProductIds([900003], undefined, "CA");
  expect(limited.error?.retryAt).toBe(now + 5000);
  await getCatalogMerchantOffersByProductIds([900003], undefined, "CA");
  expect(fetch).toHaveBeenCalledTimes(1);
  clock.mockReturnValue(now + 5001);
  globalThis.fetch = mock(async () => response(900003, "CA"));
  const retried = await getCatalogMerchantOffersByProductIds([900003], undefined, "CA");
  expect(retried.error).toBeNull();
  expect(retried.offers[900003][0].price).toBe(20);
});

// ------ Cancellation: no stale prices or rejected background loads ------
function routineWithProduct(id) {
  return [{ id: 1, products: [{ product: { id } }] }];
}

test("a routine price load cancelled before starting makes no request", async () => {
  const controller = new AbortController();
  controller.abort();
  const fetch = mock();
  globalThis.fetch = fetch;
  expect(await loadRoutinePrices(routineWithProduct(900004), "CA", controller.signal)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

test("an in-flight routine load cancels quietly and can be retried", async () => {
  const controller = new AbortController();
  globalThis.fetch = mock((_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  }));
  const pending = loadRoutinePrices(routineWithProduct(900005), "CA", controller.signal);
  controller.abort();
  expect(await pending).toBeNull();

  globalThis.fetch = mock(async () => response(900005, "CA"));
  expect(await loadRoutinePrices(routineWithProduct(900005), "CA", new AbortController().signal))
    .toEqual({ 1: { total: 20, priced: 1, missing: 0 } });
});

test("a cancelled Canadian response cannot replace a newer US result", async () => {
  const controller = new AbortController();
  let finishCanadianRequest;
  globalThis.fetch = mock(() => new Promise((resolve) => { finishCanadianRequest = resolve; }));
  const pending = loadRoutinePrices(routineWithProduct(900006), "CA", controller.signal);
  controller.abort();
  globalThis.fetch = mock(async () => response(900006, "US"));
  const current = await loadRoutinePrices(routineWithProduct(900006), "US", new AbortController().signal);
  expect(current).toEqual({ 1: { total: 15, priced: 1, missing: 0 } });
  finishCanadianRequest(response(900006, "CA"));
  expect(await pending).toBeNull();
});

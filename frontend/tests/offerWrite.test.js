// ------ Offer creation request ------
// What: sends an admin offer using its region as the only market input.
// Happy: sends the region-only payload with session cookies and mutation protection.
// Bad / failure: an API rejection remains visible to the caller.
// No real requests or database writes occur.
// ------------------------------------------------------------
import { afterEach, expect, mock, test } from "bun:test";
import { addMerchantByProductId } from "../src/lib/products";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const offer = { merchantId: 7, website: "https://example.com/product", price: 20, stock: true, shipping: "", region: "CA" };

test("offer creation sends region without currency and includes mutation protection", async () => {
  const fetch = mock(async () => Response.json({ id: 1, ...offer }));
  globalThis.fetch = fetch;
  const result = await addMerchantByProductId(11, offer);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toContain("/api/products/id/11/merchants");
  expect(JSON.parse(options.body)).toEqual(offer);
  expect(JSON.parse(options.body)).not.toHaveProperty("currency");
  expect(options).toMatchObject({ method: "POST", cache: "no-store", credentials: "include" });
  expect(new Headers(options.headers).get("x-clearup-client")).toBe("1");
  expect(result).not.toHaveProperty("currency");
});

test("offer creation preserves backend validation errors", async () => {
  globalThis.fetch = mock(async () => Response.json({ error: "Invalid offer region" }, { status: 400 }));
  await expect(addMerchantByProductId(11, offer)).rejects.toThrow("Invalid offer region");
});

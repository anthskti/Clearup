// ------ Region-switch return paths ------
// What: validates the destination before saving the shopping-region cookie.
// Happy path: return to a local page, preserving unrelated filters and the hash.
// Bad-input path: reject external URLs and paths that normalize to //host.
// Failure path: invalid destinations must not write a cookie or trigger a redirect.
// ------

import { beforeEach, expect, mock, test } from "bun:test";

const cookieSet = mock();
const getCookies = mock(async () => ({ set: cookieSet }));
const redirectSignal = new Error("Test redirect");
const redirect = mock(() => { throw redirectSignal; });
mock.module("next/headers", () => ({ cookies: getCookies }));
mock.module("next/navigation", () => ({ redirect }));
const { setShoppingRegion } = await import("../src/app/actions/region");

beforeEach(() => {
  cookieSet.mockClear();
  getCookies.mockClear();
  redirect.mockClear();
});

test.each([
  "/.//example.org",
  "//example.org",
  "https://example.org/products",
])("rejects unsafe return path %s before changing the cookie", async (path) => {
  await expect(setShoppingRegion("CA", path)).rejects.toThrow("Invalid return path");
  expect(getCookies).not.toHaveBeenCalled();
  expect(cookieSet).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

test("a local return path keeps search and hash while clearing market-dependent filters", async () => {
  await expect(setShoppingRegion("US", "/products?search=serum&region=CA&page=2&minPrice=10&maxPrice=25#results")).rejects.toBe(redirectSignal);
  expect(cookieSet).toHaveBeenCalledWith("clearup-region", "US", expect.objectContaining({ path: "/", httpOnly: true, sameSite: "lax" }));
  expect(redirect).toHaveBeenCalledWith("/products?search=serum#results");
});

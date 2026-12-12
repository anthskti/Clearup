// ------ Routine mutation requests ------
// What: checks outgoing routine requests using fake HTTP responses.
// Happy: writes send session cookies, the mutation header, and no-store.
// Read path: fetching a routine does not add the mutation header.
// Failure: backend rejection is still surfaced to the caller.
// No real network requests or database writes occur.
// ------------------------------------------------------------
import { afterEach, expect, mock, test } from "bun:test";
import {
  createRoutine, saveRoutineNotes, addProductToRoutine, deleteRoutineById,
  updateRoutineById, featureRoutine, unfeatureRoutine, getRoutineById,
} from "../src/lib/routines";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test.each([
  ["create", "POST", () => createRoutine({ name: "Test", items: [] })],
  ["notes", "PATCH", () => saveRoutineNotes(1, [])],
  ["add product", "POST", () => addProductToRoutine(1, { productId: 2, category: "serum" })],
  ["delete", "DELETE", () => deleteRoutineById(1)],
  ["update", "PUT", () => updateRoutineById(1, { name: "Updated" })],
  ["feature", "POST", () => featureRoutine(1)],
  ["unfeature", "DELETE", () => unfeatureRoutine(1)],
])("%s sends the protected mutation request", async (_name, method, run) => {
  const fetch = mock(async () => Response.json({ id: 1 }));
  globalThis.fetch = fetch;
  await run();
  const options = fetch.mock.calls[0][1];
  expect(options).toMatchObject({ method, cache: "no-store", credentials: "include" });
  expect(new Headers(options.headers).get("x-clearup-client")).toBe("1");
});

test("reads do not send a mutation header", async () => {
  const fetch = mock(async () => Response.json({ id: 1 }));
  globalThis.fetch = fetch;
  await getRoutineById("1");
  expect(new Headers(fetch.mock.calls[0][1].headers).has("x-clearup-client")).toBe(false);
});

test("routine creation sends custom details and notes without a catalog ID", async () => {
  const fetch = mock(async () => Response.json({ id: 1 }));
  globalThis.fetch = fetch;
  const item = { customBrand: "Skin 1004", customName: "Cooling Balm", category: "moisturizer", customPrice: 19.95, customCurrency: "CAD", pmNote: "Use at night" };
  await createRoutine({ name: "My routine", items: [item] });
  expect(JSON.parse(fetch.mock.calls[0][1].body).items).toEqual([item]);
});

test("a rejected routine mutation still reaches the caller", async () => {
  globalThis.fetch = mock(async () => Response.json({ error: "Forbidden" }, { status: 403 }));
  await expect(updateRoutineById(1, { name: "Updated" })).rejects.toThrow("Forbidden");
});

import { afterEach, expect, mock, test } from "bun:test";
import { exportCatalogSubmissions, getCatalogSubmissions, setCatalogSubmissionStatus } from "../src/lib/catalogSubmissions";
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test("queue reads use cookies, no-store, pagination, and cancellation", async () => {
  const fetch = mock(async () => Response.json({ submissions: [], total: 0 }));
  globalThis.fetch = fetch;
  const signal = new AbortController().signal;
  await getCatalogSubmissions("dismissed", 50, signal);
  expect(fetch.mock.calls[0][0]).toContain("status=dismissed&limit=50&offset=50");
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: "include", cache: "no-store", signal });
});

test("export and dismissal send protected mutations and preserve errors", async () => {
  const fetch = mock(async () => new Response("submission_tracking_id,brand,name\r\nid,A,B\r\n"));
  globalThis.fetch = fetch;
  expect(await (await exportCatalogSubmissions([1])).text()).toContain("A,B");
  await setCatalogSubmissionStatus([2], "dismissed");
  expect(fetch.mock.calls.map(call => call[1].method)).toEqual(["POST", "PATCH"]);
  for (const [, options] of fetch.mock.calls) {
    expect(options).toMatchObject({ credentials: "include", cache: "no-store" });
    expect(new Headers(options.headers).get("x-clearup-client")).toBe("1");
  }
  globalThis.fetch = mock(async () => Response.json({ error: "Entry dismissed" }, { status: 409 }));
  await expect(exportCatalogSubmissions([1])).rejects.toThrow("Entry dismissed");
});

test("research and resolution actions send the requested status for selected groups", async () => {
  const fetch = mock(async () => new Response(null, { status: 204 }));
  globalThis.fetch = fetch;
  for (const status of ["researching", "needs_research", "completed", "pending"]) {
    await setCatalogSubmissionStatus([12, 34], status);
  }
  expect(fetch.mock.calls.map(([, options]) => JSON.parse(options.body))).toEqual([
    { ids: [12, 34], status: "researching" },
    { ids: [12, 34], status: "needs_research" },
    { ids: [12, 34], status: "completed" },
    { ids: [12, 34], status: "pending" },
  ]);
  globalThis.fetch = mock(async () => Response.json({ error: "Group changed; refresh the queue." }, { status: 409 }));
  await expect(setCatalogSubmissionStatus([12], "completed")).rejects.toThrow("Group changed; refresh the queue.");
});

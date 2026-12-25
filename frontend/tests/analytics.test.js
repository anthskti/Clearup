import { expect, test } from "bun:test";
import { analyticsPath, sanitizeAnalyticsEvent } from "../src/lib/analytics";

test("page paths hide identifiers and exclude private or unknown routes", () => {
  expect(analyticsPath("/builder")).toBe("/builder");
  expect(analyticsPath("/routine/123")).toBe("/routine/:id");
  expect(analyticsPath("/product/id/456")).toBe("/product/id/:id");
  expect(analyticsPath("/products/category/serum")).toBe("/products/category/:category");
  for (const path of ["/profile/preferences", "/admin/users", "/reset-password", "/unknown"]) {
    expect(analyticsPath(path)).toBeNull();
  }
});

test("the send boundary strips private content and automatic person properties", () => {
  const event = sanitizeAnalyticsEvent({
    uuid: "test", event: "routine_created", $set: { email: "private@example.test" },
    $set_once: { $initial_current_url: "https://clearup.test/?token=private" },
    properties: {
      distinct_id: "internal-user-id", product_count: 3, surface: "builder",
      token: "test-project-token",
      email: "private@example.test", title: "Private title", notes: "Private notes",
      skin_tags: ["sensitive"], $referrer: "https://example.test/private",
      $current_url: "https://clearup.test/?secret=value", $set: { name: "Private" },
    },
  });
  expect(event.properties).toEqual({
    distinct_id: "internal-user-id", product_count: 3, surface: "builder", token: "test-project-token",
  });
  expect(event.$set).toBeUndefined();
  expect(event.$set_once).toBeUndefined();
});

test("pageview URLs lose IDs, query strings and fragments at the send boundary", () => {
  const event = sanitizeAnalyticsEvent({
    uuid: "test", event: "$pageview",
    properties: { $current_url: "https://clearup.test/routine/123?token=private#notes", $pathname: "/routine/123" },
  });
  expect(event.properties).toEqual({
    $current_url: "https://clearup.test/routine/:id", $pathname: "/routine/:id",
  });
  expect(sanitizeAnalyticsEvent({ uuid: "test", event: "$pageview", properties: { $current_url: "https://clearup.test/reset-password?token=private" } })).toBeNull();
});

test("unapproved automatic events and invalid pageviews are dropped", () => {
  expect(sanitizeAnalyticsEvent({ uuid: "test", event: "$set", properties: {} })).toBeNull();
  expect(sanitizeAnalyticsEvent({ uuid: "test", event: "$autocapture", properties: {} })).toBeNull();
  expect(sanitizeAnalyticsEvent({ uuid: "test", event: "$pageview", properties: {} })).toBeNull();
});

test.each(["production", "development"])("%s skips SDK initialization when tracking is disabled or unconfigured", (environment) => {
  const result = Bun.spawnSync({
    cmd: [process.execPath, "--eval", `import posthog from "posthog-js";
      await import("./src/instrumentation-client.ts");
      console.log(JSON.stringify({ initialized: posthog.__loaded }));`],
    cwd: import.meta.dir + "/..",
    env: { ...process.env, NODE_ENV: environment,
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: environment === "production" ? "test-token" : "",
      NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com" },
  });
  expect(result.exitCode).toBe(0);
  expect(JSON.parse(result.stdout.toString())).toEqual({ initialized: false });
});

test("identity changes reset accounts, and a capture failure does not escape", () => {
  const result = Bun.spawnSync({
    cmd: [process.execPath, "--eval", `import posthog from "posthog-js";
      const calls = [];
      let userId = null;
      posthog.get_property = () => userId;
      posthog.get_distinct_id = () => userId ?? "anonymous-test-id";
      posthog.identify = (id) => { userId = id; calls.push("identify:" + id); };
      posthog.reset = () => { userId = null; calls.push("reset"); };
      posthog.capture = (event, properties) => {
        if (event === "product_added") calls.push(event + ":" + properties.auth_state);
        else throw new Error("blocked");
      };
      const { syncAnalyticsIdentity, captureAnalytics } = await import("./src/lib/analytics.ts");
      captureAnalytics("product_added", { item_kind: "catalog" });
      syncAnalyticsIdentity("CA", null);
      syncAnalyticsIdentity("CA", null);
      syncAnalyticsIdentity("CA", "first");
      syncAnalyticsIdentity("CA", "first");
      syncAnalyticsIdentity("US", "second");
      captureAnalytics("routine_created", { product_count: 1 });
      syncAnalyticsIdentity("US", null);
      console.log(JSON.stringify(calls));`],
    cwd: import.meta.dir + "/..",
    env: { ...process.env, NODE_ENV: "development",
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "test-token",
      NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com" },
  });
  expect(result.exitCode).toBe(0);
  expect(JSON.parse(result.stdout.toString())).toEqual([
    "product_added:guest", "identify:first", "reset", "identify:second", "reset",
  ]);
});

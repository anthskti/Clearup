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

test("analytics keeps supported event properties and excludes search text", () => {
  function sanitize(event, properties) {
    return sanitizeAnalyticsEvent({ uuid: "test", event, properties }).properties;
  }

  expect(sanitize("catalog_search_empty", {
    query: "person@example.test", active_category: "serum", surface: "catalog",
  })).toEqual({ active_category: "serum", surface: "catalog" });
  expect(sanitize("routine_link_copied", {
    surface: "routine_page", is_own_routine: false,
  })).toEqual({ surface: "routine_page", is_own_routine: false });
  expect(sanitize("merchant_link_clicked", {
    merchant_name: "YesStyle", currency: "CAD", surface: "product_page",
  })).toEqual({ merchant_name: "YesStyle", currency: "CAD", surface: "product_page" });
  expect(sanitize("routine_exported_png", {
    product_count: 3, layout_mode: "2-col",
  })).toEqual({ product_count: 3, layout_mode: "2-col" });
  expect(sanitize("signup_completed", {
    auth_provider: "google", email: "person@example.test",
  })).toEqual({ auth_provider: "google" });
});

test("routine analytics sends only valid featured IDs and strips titles even for featured routines", () => {
  function sanitize(event, properties) {
    return sanitizeAnalyticsEvent({ uuid: "test", event, properties }).properties;
  }

  for (const title of ["Original title", "person@example.test"]) {
    expect(sanitize("routine_viewed", {
      is_featured: true, featured_routine_id: 42, routine_title: title,
    })).toEqual({ is_featured: true, featured_routine_id: 42 });
  }
  expect(sanitize("routine_viewed", {
    is_featured: false, featured_routine_id: 42, routine_title: "My draft",
  })).toEqual({ is_featured: false });
  for (const id of ["42", 0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    expect(sanitize("routine_viewed", {
      is_featured: true, featured_routine_id: id,
    })).toEqual({ is_featured: true });
  }
  expect(sanitize("routine_created", { featured_routine_id: 42 })).toEqual({});
});

test.each([
  ["production", "test-token", "https://us.i.posthog.com", { optOutByDefault: true }],
  ["development", "test-token", "https://us.i.posthog.com", { optOutByDefault: false }],
  ["production", "", "https://us.i.posthog.com", null],
  ["production", "test-token", "", null],
  ["test", "test-token", "https://us.i.posthog.com", null],
])("%s initializes PostHog only in configured builds", (environment, token, host, expected) => {
  const result = Bun.spawnSync({
    cmd: [process.execPath, "--eval", `import posthog from "posthog-js";
      let config = null;
      posthog.init = (_token, options) => {
        config = { optOutByDefault: options.opt_out_capturing_by_default };
      };
      await import("./src/instrumentation-client.ts");
      console.log(JSON.stringify(config));`],
    cwd: import.meta.dir + "/..",
    env: { ...process.env, NODE_ENV: environment,
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: token,
      NEXT_PUBLIC_POSTHOG_HOST: host },
  });
  expect(result.exitCode).toBe(0);
  expect(JSON.parse(result.stdout.toString())).toEqual(expected);
});

test("browser privacy signals block opt-in without changing the saved preference", () => {
  const result = Bun.spawnSync({
    cmd: [process.execPath, "--no-env-file", "--eval", `import { strict as assert } from "node:assert";
      import posthog from "posthog-js";
      const { analyticsPrivacySignalActive, setAnalyticsConsent } = await import("./src/lib/analytics.ts");
      const calls = [];
      posthog.has_opted_out_capturing = () => true;
      posthog.reset = () => calls.push("reset");
      posthog.opt_in_capturing = () => calls.push("opt-in");
      const signals = [
        ["doNotTrack", "1"],
        ["msDoNotTrack", "yes"],
        ["globalPrivacyControl", true],
      ];
      for (const [key, value] of signals) {
        Object.defineProperty(globalThis.navigator, key, { value, configurable: true });
        assert.equal(analyticsPrivacySignalActive(), true);
        assert.equal(setAnalyticsConsent(true), false);
        delete globalThis.navigator[key];
      }
      globalThis.window = { doNotTrack: "1" };
      assert.equal(analyticsPrivacySignalActive(), true);
      assert.equal(setAnalyticsConsent(true), false);
      delete globalThis.window;
      assert.deepEqual(calls, []);
      Object.defineProperty(globalThis.navigator, "doNotTrack", { value: "0" });
      Object.defineProperty(globalThis.navigator, "globalPrivacyControl", { value: false });
      assert.equal(analyticsPrivacySignalActive(), false);
      assert.equal(setAnalyticsConsent(true), true);
      assert.deepEqual(calls, ["reset", "opt-in"]);`],
    cwd: import.meta.dir + "/..",
    env: { ...process.env, NODE_ENV: "development",
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "test-token",
      NEXT_PUBLIC_POSTHOG_HOST: "https://posthog.example.test" },
  });
  expect(result.stderr.toString()).toBe("");
  expect(result.exitCode).toBe(0);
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
      const {
        syncAnalyticsIdentity, captureAnalytics, getAnalyticsViewer, pauseAnalytics, subscribeAnalyticsViewer,
      } = await import("./src/lib/analytics.ts");
      const viewers = [];
      const unsubscribe = subscribeAnalyticsViewer(() => {
        const viewer = getAnalyticsViewer();
        viewers.push(viewer ? [viewer.userId, viewer.region, userId] : null);
      });
      captureAnalytics("product_added", { item_kind: "catalog" });
      syncAnalyticsIdentity("CA", null);
      syncAnalyticsIdentity("CA", null);
      syncAnalyticsIdentity("CA", "first");
      syncAnalyticsIdentity("CA", "first");
      pauseAnalytics();
      syncAnalyticsIdentity("US", "second");
      captureAnalytics("routine_created", { product_count: 1 });
      syncAnalyticsIdentity("US", null);
      unsubscribe();
      console.log(JSON.stringify({ calls, viewers }));`],
    cwd: import.meta.dir + "/..",
    env: { ...process.env, NODE_ENV: "development",
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "test-token",
      NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com" },
  });
  expect(result.exitCode).toBe(0);
  expect(JSON.parse(result.stdout.toString())).toEqual({
    calls: ["product_added:guest", "identify:first", "reset", "identify:second", "reset"],
    viewers: [[null, "CA", null], ["first", "CA", "first"], null, ["second", "US", "second"], [null, "US", null]],
  });
});

test("verification resends recover the matching same-browser signup until verification consumes it", () => {
  const result = Bun.spawnSync({
    cmd: [process.execPath, "--no-env-file", "--eval", `import { strict as assert } from "node:assert";
      import posthog from "posthog-js";
      const storage = new Map();
      globalThis.localStorage = {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: (key) => storage.delete(key),
      };
      let optedOut = false;
      const captures = [];
      posthog.has_opted_out_capturing = () => optedOut;
      posthog.capture = (event, properties) => captures.push([event, properties.auth_provider]);
      const { syncAnalyticsIdentity } = await import("./src/lib/analytics.ts");
      const { prepareEmailSignupEvent, emailVerificationCallbackUrl, captureVerifiedEmailSignup, resolvePendingEmailSignupEvent } =
        await import("./src/lib/emailSignupAnalytics.ts");
      syncAnalyticsIdentity("CA", null);
      const key = "clearup:pending-email-signup";
      const email = "person@example.test";
      const id = await prepareEmailSignupEvent(" Person@Example.Test ");
      assert.ok(id);
      const pending = storage.get(key);
      assert.equal(pending.toLowerCase().includes(email), false);
      const callback = async (candidate, address = email) => {
        const resolvedId = await resolvePendingEmailSignupEvent(candidate, address);
        return new URL(emailVerificationCallbackUrl("https://clearup.test", true, resolvedId));
      };
      for (const candidate of [id, null, null]) {
        const url = await callback(candidate);
        assert.equal(url.searchParams.get("signup_event_id"), id);
        assert.equal(url.searchParams.get("next"), "builder");
        assert.equal(url.searchParams.get("verified"), "1");
      }
      assert.equal((await callback("different-id")).searchParams.has("signup_event_id"), false);
      for (const candidate of [id, null]) {
        assert.equal((await callback(candidate, "other@example.test")).searchParams.has("signup_event_id"), false);
      }
      optedOut = true;
      assert.equal((await callback(null)).searchParams.has("signup_event_id"), false);
      optedOut = false;
      storage.clear();
      captureVerifiedEmailSignup(id);
      assert.deepEqual(captures, []);
      storage.set(key, pending);
      captureVerifiedEmailSignup(id);
      captureVerifiedEmailSignup(id);
      assert.deepEqual(captures, [["signup_completed", "email"]]);
      assert.equal((await callback(null)).searchParams.has("signup_event_id"), false);
      storage.set(key, JSON.stringify({ ...JSON.parse(pending), expiresAt: 0 }));
      assert.equal((await callback(null)).searchParams.has("signup_event_id"), false);
      captureVerifiedEmailSignup(id);
      storage.set(key, JSON.stringify({ id, expiresAt: Date.now() + 60_000 }));
      assert.equal((await callback(id)).searchParams.get("signup_event_id"), id);
      assert.equal((await callback(null)).searchParams.has("signup_event_id"), false);
      assert.equal(captures.length, 1);`],
    cwd: import.meta.dir + "/..",
    env: { ...process.env, NODE_ENV: "development",
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "test-token",
      NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com" },
  });
  expect(result.stderr.toString()).toBe("");
  expect(result.exitCode).toBe(0);
});

import posthog from "posthog-js";

const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const apiHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;

if (projectToken && apiHost) {
  posthog.init(projectToken, {
    api_host: apiHost,
    defaults: "2026-08-30",
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_heatmaps: false,
    capture_performance: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    rageclick: false,
    disable_session_recording: true,
    disable_surveys: true,
    person_profiles: "identified_only",
    // Persistent identity and attribution will be configured with the real events.
    persistence: "memory",
    save_referrer: false,
    save_campaign_params: false,
    property_denylist: [
      "$current_url",
      "$pathname",
      "$referrer",
      "$referring_domain",
      "$initial_current_url",
      "$initial_pathname",
      "$initial_referrer",
      "$initial_referring_domain",
      "$session_entry_url",
      "$session_entry_pathname",
      "$session_entry_referrer",
    ],
  });

  if (process.env.NODE_ENV === "development") {
    // Explicit, once-per-page verification; loading the app does not send a test event.
    window.addEventListener(
      "clearup:posthog-test",
      () => posthog.capture("posthog_setup_test", { event_version: 1 }),
      { once: true },
    );
  }
}

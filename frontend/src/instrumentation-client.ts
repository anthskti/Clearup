import posthog from "posthog-js";
import { analyticsEnabled, sanitizeAnalyticsEvent } from "@/lib/analytics";

const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const apiHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;

if (analyticsEnabled && projectToken && apiHost) {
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
    // Local development only; keep returning test visits and login/logout linked correctly.
    persistence: "localStorage",
    cross_subdomain_cookie: false,
    internal_or_test_user_hostname: null,
    save_referrer: false,
    save_campaign_params: false,
    before_send: sanitizeAnalyticsEvent,
  });
}

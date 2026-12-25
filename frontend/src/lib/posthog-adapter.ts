import posthog, { type CaptureResult } from "posthog-js";
import { analyticsEnabled } from "@/lib/analytics-config";

type AnalyticsSanitizer = (event: CaptureResult | null) => CaptureResult | null;

export function initializePosthog(sanitizeEvent: AnalyticsSanitizer): void {
  const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  const apiHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!analyticsEnabled || !projectToken || !apiHost) return;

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
    persistence: "memory",
    opt_out_capturing_by_default: process.env.NODE_ENV === "production",
    opt_out_capturing_persistence_type: "localStorage",
    respect_dnt: true,
    cross_subdomain_cookie: false,
    internal_or_test_user_hostname: null,
    save_referrer: false,
    save_campaign_params: false,
    before_send: sanitizeEvent,
    advanced_disable_flags: true,
  });
}

export function hasOptedOut(): boolean {
  return posthog.has_opted_out_capturing();
}

export function optIn(): void {
  posthog.opt_in_capturing({ captureEventName: false });
}

export function optOut(): void {
  posthog.opt_out_capturing();
}

export function resetIdentity(): void {
  posthog.reset(true);
}

export function explicitConsentGranted(): boolean {
  return posthog.get_explicit_consent_status() === "granted";
}

export function currentUserId(): string | undefined {
  return posthog.get_property("$user_id");
}

export function currentDistinctId(): string {
  return posthog.get_distinct_id();
}

export function identifyUser(userId: string): void {
  posthog.identify(userId);
}

export function capturePosthogEvent(event: string, properties: Record<string, unknown>): void {
  posthog.capture(event, properties);
}

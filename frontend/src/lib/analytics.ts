import posthog, { type CaptureResult } from "posthog-js";
import { analyticsEnabled } from "@/lib/analytics-config";
import type { Region } from "@/lib/region";

export { analyticsEnabled } from "@/lib/analytics-config";

type AnalyticsEvent = "$pageview" | "builder_entered" | "product_added" | "routine_created"
  | "routine_exported_png" | "routine_viewed" | "routine_copied_to_builder" | "merchant_link_clicked"
  | "product_viewed" | "routine_link_copied" | "catalog_search_empty" | "signup_completed";

export type AnalyticsSurface = "builder" | "routine" | "product" | "catalog" | "routine_page" | "product_page";
type AnalyticsProperties = {
  surface?: AnalyticsSurface;
  product_count?: number;
  product_id?: number;
  item_kind?: "catalog" | "custom";
  format?: "png";
  export_method?: "download" | "share";
  routine_relationship?: "own" | "other";
  is_own_routine?: boolean;
  is_featured?: boolean;
  featured_routine_id?: number;
  merchant_name?: string;
  currency?: "CAD" | "USD";
  layout_mode?: "1-col" | "2-col";
  active_category?: string;
  auth_provider?: "email" | "google";
  $pathname?: string;
  $current_url?: string;
};

const allowedEvents = new Set<string>([
  "$pageview", "$identify", "builder_entered", "product_added", "routine_created",
  "routine_exported_png", "routine_viewed", "routine_copied_to_builder", "merchant_link_clicked", "product_viewed",
  "routine_link_copied", "catalog_search_empty", "signup_completed",
]);
const allowedProperties = new Set([
  "token", // The SDK uses this public project token to route the event.
  "event_version", "region", "auth_state", "surface", "product_count", "item_kind",
  "format", "export_method", "routine_relationship", "$pathname", "$current_url",
  "distinct_id", "$device_id", "$anon_distinct_id", "$user_id", "$is_identified",
  "$process_person_profile", "$session_id", "$window_id", "$insert_id",
  "$lib", "$lib_version", "$browser", "$browser_version", "$os", "$os_version",
  "$device_type", "$screen_height", "$screen_width", "$viewport_height", "$viewport_width",
]);

const eventProperties: Partial<Record<AnalyticsEvent, readonly (keyof AnalyticsProperties)[]>> = {
  routine_link_copied: ["is_own_routine"],
  catalog_search_empty: ["active_category"],
  signup_completed: ["auth_provider"],
  merchant_link_clicked: ["merchant_name", "currency"],
  routine_exported_png: ["layout_mode"],
  routine_viewed: ["is_featured"],
};

export function analyticsPath(pathname: string): string | null {
  if (["/", "/builder", "/products", "/routines", "/about-clearup", "/faq", "/privacy", "/tos"].includes(pathname)) return pathname;
  if (/^\/routine\/[^/]+$/.test(pathname)) return "/routine/:id";
  if (/^\/product\/id\/[^/]+$/.test(pathname)) return "/product/id/:id";
  if (/^\/products\/category\/[^/]+$/.test(pathname)) return "/products/category/:category";
  // Account, admin, reset links, and unknown routes are deliberately excluded.
  return null;
}

export function sanitizeAnalyticsEvent(event: CaptureResult | null): CaptureResult | null {
  if (!event || !allowedEvents.has(event.event)) return null;
  const extraProperties = eventProperties[event.event as AnalyticsEvent] ?? [];
  const properties = Object.fromEntries(Object.entries(event.properties).filter(([key, value]) =>
    (allowedProperties.has(key) || extraProperties.some((property) => property === key))
      && (typeof value === "string" || typeof value === "boolean"
      || (typeof value === "number" && Number.isFinite(value))),
  ));
  if (event.event === "routine_viewed" && properties.is_featured === true) {
    const featuredRoutineId = event.properties.featured_routine_id;
    if (typeof featuredRoutineId === "number" && Number.isSafeInteger(featuredRoutineId) && featuredRoutineId > 0) {
      properties.featured_routine_id = featuredRoutineId;
    }
  }
  const productId = event.properties.product_id;
  if (event.event === "product_viewed") {
    if (typeof productId !== "number" || !Number.isSafeInteger(productId) || productId <= 0) return null;
    properties.product_id = productId;
  }
  // Re-sanitize at the send boundary, including any values supplied by the SDK.
  delete properties.$pathname;
  delete properties.$current_url;
  if (event.event === "$pageview") {
    try {
      const url = new URL(String(event.properties.$current_url));
      const path = analyticsPath(url.pathname);
      if (!path) return null;
      properties.$pathname = path;
      properties.$current_url = url.origin + path;
    } catch {
      return null;
    }
  }
  // Keep identity linking, but never send automatic person properties or nested user data.
  return { uuid: event.uuid, event: event.event, timestamp: event.timestamp, properties };
}

let context: { region: Region; userId: string | null } | null = null;
const contextListeners = new Set<() => void>();

export function getAnalyticsViewer() {
  return context;
}

export function subscribeAnalyticsViewer(listener: () => void) {
  contextListeners.add(listener);
  return () => { contextListeners.delete(listener); };
}

function setAnalyticsViewer(viewer: typeof context) {
  if (context?.userId === viewer?.userId && context?.region === viewer?.region) return;
  context = viewer;
  for (const listener of contextListeners) listener();
}
const queueBeforeSession = new Set<AnalyticsEvent>([
  "product_added", "signup_completed", "catalog_search_empty", "routine_link_copied",
]);
const pendingEvents: { event: AnalyticsEvent; properties: AnalyticsProperties }[] = [];

export const analyticsConsentChangedEvent = "clearup:analytics-consent-changed";

function isYesLikePrivacySignal(value: unknown): boolean {
  return value === true || value === 1 || (typeof value === "string" && ["true", "1", "yes"].includes(value));
}

export function analyticsPrivacySignalActive(): boolean {
  if (typeof navigator === "undefined") return false;

  const privacyNavigator = navigator as Navigator & {
    msDoNotTrack?: unknown;
    globalPrivacyControl?: unknown;
  };
  const privacyWindow = typeof window === "undefined"
    ? null
    : window as Window & { doNotTrack?: unknown };

  return [
    privacyNavigator.doNotTrack,
    privacyNavigator.msDoNotTrack,
    privacyWindow?.doNotTrack,
    privacyNavigator.globalPrivacyControl,
  ].some(isYesLikePrivacySignal);
}

export function analyticsConsentGranted(): boolean {
  return analyticsEnabled && !posthog.has_opted_out_capturing();
}

export function setAnalyticsConsent(granted: boolean): boolean {
  if (!analyticsEnabled || (granted && analyticsPrivacySignalActive())) return false;

  try {
    if (granted) {
      // Drop any identity held from before a prior opt-out before collection resumes.
      if (posthog.has_opted_out_capturing()) posthog.reset(true);
      posthog.opt_in_capturing({ captureEventName: false });
    } else {
      setAnalyticsViewer(null);
      pendingEvents.length = 0;
      posthog.opt_out_capturing();
    }
    if (typeof window !== "undefined") window.dispatchEvent(new Event(analyticsConsentChangedEvent));
    return true;
  } catch {
    return false;
  }
}

export function pauseAnalytics(): void {
  setAnalyticsViewer(null);
  if (!analyticsConsentGranted()) pendingEvents.length = 0;
}

export function syncAnalyticsIdentity(region: Region, userId: string | null): boolean {
  if (!analyticsConsentGranted()) {
    setAnalyticsViewer(null);
    return false;
  }
  try {
    const previousUserId = posthog.get_property("$user_id");
    if (previousUserId && previousUserId !== userId) {
      const hadExplicitConsent = posthog.get_explicit_consent_status() === "granted";
      posthog.reset(true);
      if (hadExplicitConsent) posthog.opt_in_capturing({ captureEventName: false });
    }
    if (userId && posthog.get_distinct_id() !== userId) posthog.identify(userId);
    setAnalyticsViewer({ region, userId });
    // Early actions can complete before the initial session lookup.
    for (const { event, properties } of pendingEvents.splice(0)) {
      captureAnalytics(event, properties);
    }
    return true;
  } catch {
    setAnalyticsViewer(null);
    return false;
  }
}

export function captureAnalytics(event: AnalyticsEvent, properties: AnalyticsProperties = {}): void {
  if (!analyticsConsentGranted()) return;
  if (!context) {
    if (queueBeforeSession.has(event) && pendingEvents.length < 50) {
      pendingEvents.push({ event, properties });
    }
    return;
  }
  try {
    posthog.capture(event, {
      ...properties,
      region: context.region,
      auth_state: context.userId ? "authenticated" : "guest",
      event_version: 1,
    });
  } catch {
    // Analytics must never interrupt saving, sharing, or navigation.
  }
}

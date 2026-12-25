import posthog, { type CaptureResult } from "posthog-js";
import type { Region } from "@/lib/region";

// Production collection stays off until consent and rollout are agreed.
export const analyticsEnabled = process.env.NODE_ENV === "development"
  && Boolean(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN && process.env.NEXT_PUBLIC_POSTHOG_HOST);

type AnalyticsEvent = "$pageview" | "builder_entered" | "product_added" | "routine_created"
  | "routine_exported_png" | "routine_viewed" | "routine_copied_to_builder" | "merchant_link_clicked" | "product_viewed";

export type AnalyticsSurface = "builder" | "routine" | "product";
type AnalyticsProperties = {
  surface?: AnalyticsSurface;
  product_count?: number;
  product_id?: number;
  item_kind?: "catalog" | "custom";
  format?: "png";
  export_method?: "download" | "share";
  routine_relationship?: "own" | "other";
  $pathname?: string;
  $current_url?: string;
};

const allowedEvents = new Set<string>([
  "$pageview", "$identify", "builder_entered", "product_added", "routine_created",
  "routine_exported_png", "routine_viewed", "routine_copied_to_builder", "merchant_link_clicked", "product_viewed",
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
  const properties = Object.fromEntries(Object.entries(event.properties).filter(([key, value]) =>
    allowedProperties.has(key) && (typeof value === "string" || typeof value === "boolean"
      || (typeof value === "number" && Number.isFinite(value))),
  ));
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

let context: { region: Region; auth_state: "guest" | "authenticated" } | null = null;
const pendingProductAdds: AnalyticsProperties[] = [];

export function pauseAnalytics(): void {
  context = null;
}

export function syncAnalyticsIdentity(region: Region, userId: string | null): boolean {
  if (!analyticsEnabled) return false;
  try {
    const previousUserId = posthog.get_property("$user_id");
    if (previousUserId && previousUserId !== userId) posthog.reset(true);
    if (userId && posthog.get_distinct_id() !== userId) posthog.identify(userId);
    context = { region, auth_state: userId ? "authenticated" : "guest" };
    // A pending catalog add can commit before the session lookup completes.
    for (const properties of pendingProductAdds.splice(0)) {
      captureAnalytics("product_added", properties);
    }
    return true;
  } catch {
    context = null;
    return false;
  }
}

export function captureAnalytics(event: AnalyticsEvent, properties: AnalyticsProperties = {}): void {
  if (!analyticsEnabled) return;
  if (!context) {
    if (event === "product_added" && pendingProductAdds.length < 50) {
      pendingProductAdds.push(properties);
    }
    return;
  }
  try {
    posthog.capture(event, { ...properties, ...context, event_version: 1 });
  } catch {
    // Analytics must never interrupt saving, sharing, or navigation.
  }
}

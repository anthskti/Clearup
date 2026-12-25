"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import {
  analyticsConsentChangedEvent,
  analyticsConsentGranted,
  analyticsPath,
  captureAnalytics,
  pauseAnalytics,
  syncAnalyticsIdentity,
} from "@/lib/analytics";
import { useRegion } from "@/components/RegionProvider";

export default function AnalyticsTracker() {
  const pathname = usePathname();
  const region = useRegion();
  const { data: session, isPending, error } = authClient.useSession();
  const userId = session?.user.id ?? null;
  const lastPath = useRef<string | null>(null);
  const [consentRevision, setConsentRevision] = useState(0);

  useEffect(() => {
    const handleConsentChange = () => setConsentRevision((revision) => revision + 1);
    window.addEventListener(analyticsConsentChangedEvent, handleConsentChange);
    // PostHog persists consent in localStorage, so a choice in another tab must
    // also pause or resume this tab's tracker.
    window.addEventListener("storage", handleConsentChange);
    return () => {
      window.removeEventListener(analyticsConsentChangedEvent, handleConsentChange);
      window.removeEventListener("storage", handleConsentChange);
    };
  }, []);

  useEffect(() => {
    if (!analyticsConsentGranted()) {
      lastPath.current = null;
      pauseAnalytics();
      return;
    }
    // Wait for auth rather than attaching activity to a stale account after logout.
    if (isPending || error) {
      pauseAnalytics();
      return;
    }
    if (!syncAnalyticsIdentity(region, userId)) return;
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    const path = analyticsPath(pathname);
    if (!path) return;
    captureAnalytics("$pageview", { $pathname: path, $current_url: window.location.origin + path });
    if (path === "/builder") captureAnalytics("builder_entered", { surface: "builder" });
  }, [pathname, region, userId, isPending, error, consentRevision]);

  return null;
}

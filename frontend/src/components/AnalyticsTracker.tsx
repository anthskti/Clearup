"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import {
  analyticsConsentChangedEvent,
  analyticsConsentGranted,
  analyticsPath,
  captureAnalytics,
  getAnalyticsViewer,
  pauseAnalytics,
  subscribeAnalyticsViewer,
  syncAnalyticsIdentity,
} from "@/lib/analytics";
import { useRegion } from "@/components/RegionProvider";

const AnalyticsViewerContext = createContext<{ userId: string | null } | null>(null);

export function useAnalyticsViewer() {
  return useContext(AnalyticsViewerContext);
}

export default function AnalyticsTracker({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const region = useRegion();
  const { data: session, isPending, error } = authClient.useSession();
  const userId = session?.user.id ?? null;
  const lastPath = useRef<string | null>(null);
  const [consentRevision, setConsentRevision] = useState(0);
  const syncedViewer = useSyncExternalStore(subscribeAnalyticsViewer, getAnalyticsViewer, () => null);
  // Treat the previous viewer as unavailable as soon as auth or region changes.
  const viewer = !isPending && !error
    && syncedViewer?.userId === userId
    && syncedViewer.region === region
    ? syncedViewer
    : null;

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
    syncAnalyticsIdentity(region, userId);
  }, [pathname, region, userId, isPending, error, consentRevision]);

  useEffect(() => {
    if (!viewer || lastPath.current === pathname) return;
    lastPath.current = pathname;
    const path = analyticsPath(pathname);
    if (!path) return;
    captureAnalytics("$pageview", { $pathname: path, $current_url: window.location.origin + path });
    if (path === "/builder") captureAnalytics("builder_entered", { surface: "builder" });
  }, [pathname, viewer]);

  return <AnalyticsViewerContext value={viewer}>{children}</AnalyticsViewerContext>;
}

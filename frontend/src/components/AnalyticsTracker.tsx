"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { analyticsPath, captureAnalytics, pauseAnalytics, syncAnalyticsIdentity } from "@/lib/analytics";
import { useRegion } from "@/components/RegionProvider";

export default function AnalyticsTracker() {
  const pathname = usePathname();
  const region = useRegion();
  const { data: session, isPending, error } = authClient.useSession();
  const userId = session?.user.id ?? null;
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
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
  }, [pathname, region, userId, isPending, error]);

  return null;
}

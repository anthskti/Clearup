"use client";

import type { ComponentProps } from "react";
import { captureAnalytics, type AnalyticsSurface } from "@/lib/analytics";
import type { Currency } from "@/lib/region";

export default function MerchantLink({ surface, merchantName, currency, ...props }: ComponentProps<"a"> & { surface: AnalyticsSurface; merchantName?: string; currency?: Currency }) {
  const trackClick = () => captureAnalytics("merchant_link_clicked", {
    surface,
    ...(merchantName?.trim() ? { merchant_name: merchantName.trim() } : {}),
    ...(currency ? { currency } : {}),
  });
  return <a {...props}
    onClick={(event) => {
      props.onClick?.(event);
      if (!event.defaultPrevented) trackClick();
    }}
    onAuxClick={(event) => {
      props.onAuxClick?.(event);
      if (event.button === 1 && !event.defaultPrevented) trackClick();
    }}
  />;
}

"use client";

import type { ComponentProps } from "react";
import { captureAnalytics, type AnalyticsSurface } from "@/lib/analytics";

export default function MerchantLink({ surface, ...props }: ComponentProps<"a"> & { surface: AnalyticsSurface }) {
  return <a {...props}
    onClick={(event) => {
      props.onClick?.(event);
      if (!event.defaultPrevented) captureAnalytics("merchant_link_clicked", { surface });
    }}
    onAuxClick={(event) => {
      props.onAuxClick?.(event);
      if (event.button === 1 && !event.defaultPrevented) captureAnalytics("merchant_link_clicked", { surface });
    }}
  />;
}

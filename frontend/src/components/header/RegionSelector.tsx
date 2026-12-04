"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

export default function RegionSelector() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const region = searchParams.get("region") === "US" ? "US" : "CA";

  useEffect(() => {
    // Browser history can restore a cached route without running the proxy.
    document.cookie = `clearup-region=${region}; path=/; max-age=31536000; samesite=lax`;
  }, [region]);

  return (
    <>
      <label className="sr-only" htmlFor="region-selector">Shopping region and currency</label>
      <select
        id="region-selector"
        aria-label="Shopping region and currency"
        value={region}
        onChange={(event) => {
          const nextRegion = event.target.value === "US" ? "US" : "CA";
          const params = new URLSearchParams(searchParams.toString());
          params.delete("page");
          params.delete("minPrice");
          params.delete("maxPrice");
          params.set("region", nextRegion);
          document.cookie = `clearup-region=${nextRegion}; path=/; max-age=31536000; samesite=lax`;
          router.push(`${pathname}${params.size ? `?${params}` : ""}`);
          // Discard links prefetched using the previous country's cookie.
          router.refresh();
        }}
        className="h-9 max-w-40 rounded-lg border border-zinc-200 bg-white px-2 text-xs text-zinc-700"
      >
        <option value="CA">Canada · CAD</option>
        <option value="US">United States · USD</option>
      </select>
    </>
  );
}

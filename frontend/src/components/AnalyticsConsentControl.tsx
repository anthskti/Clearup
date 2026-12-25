"use client";

import { useEffect, useState } from "react";
import {
  analyticsConsentChangedEvent,
  analyticsConsentGranted,
  analyticsEnabled,
  analyticsPrivacySignalActive,
  setAnalyticsConsent,
} from "@/lib/analytics";

export default function AnalyticsConsentControl() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [privacySignalActive, setPrivacySignalActive] = useState(false);

  useEffect(() => {
    const syncConsent = () => {
      setPrivacySignalActive(analyticsPrivacySignalActive());
      setEnabled(analyticsConsentGranted());
    };
    syncConsent();
    window.addEventListener(analyticsConsentChangedEvent, syncConsent);
    window.addEventListener("storage", syncConsent);
    return () => {
      window.removeEventListener(analyticsConsentChangedEvent, syncConsent);
      window.removeEventListener("storage", syncConsent);
    };
  }, []);

  function toggleConsent() {
    if (enabled === null || !setAnalyticsConsent(!enabled)) return;
    setEnabled(analyticsConsentGranted());
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold text-zinc-900">Product analytics</p>
        <p
          id={privacySignalActive ? "analytics-privacy-signal" : undefined}
          className="mt-1 text-sm leading-6 text-zinc-600"
        >
          {privacySignalActive
            ? "Your browser’s Do Not Track or Global Privacy Control setting keeps analytics off."
            : analyticsEnabled
              ? "Allow Clearup to collect limited, privacy-filtered product usage events."
              : "Product analytics are currently disabled for Clearup visitors."}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled === true}
        aria-label="Allow product analytics"
        aria-describedby={privacySignalActive ? "analytics-privacy-signal" : undefined}
        disabled={!analyticsEnabled || privacySignalActive || enabled === null}
        onClick={toggleConsent}
        className="inline-flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-2 text-sm font-medium text-zinc-800 outline-offset-4 focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55"
      >
        <span>{enabled === null ? "Loading…" : enabled ? "On" : "Off"}</span>
        <span
          aria-hidden="true"
          className={`relative h-6 w-11 rounded-full transition-colors motion-reduce:transition-none ${
            enabled ? "bg-brand" : "bg-zinc-300"
          }`}
        >
          <span
            className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${
              enabled ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </span>
      </button>
    </div>
  );
}

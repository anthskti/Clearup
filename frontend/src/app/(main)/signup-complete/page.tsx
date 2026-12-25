"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { analyticsConsentGranted, captureAnalytics } from "@/lib/analytics";

function SignupComplete() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const eventId = searchParams.get("event_id");
  const destination = searchParams.get("next") === "builder" ? "/builder" : "/";
  const { data: session, isPending } = authClient.useSession();

  useEffect(() => {
    if (isPending) return;

    // Better Auth sends this URL only for a newly registered social account.
    // Match and consume the nonce created before OAuth so copied URLs cannot emit it.
    if (session?.user.id && eventId && /^[0-9a-f-]{36}$/i.test(eventId)) {
      try {
        if (window.sessionStorage.getItem("clearup:pending-google-signup") === eventId) {
          window.sessionStorage.removeItem("clearup:pending-google-signup");
          if (analyticsConsentGranted()) captureAnalytics("signup_completed", { auth_provider: "google" });
        }
      } catch {
        // Fail closed when the pending OAuth attempt cannot be verified.
      }
    }
    router.replace(destination);
  }, [destination, eventId, isPending, router, session?.user.id]);

  return null;
}

export default function SignupCompletePage() {
  return <Suspense fallback={null}><SignupComplete /></Suspense>;
}

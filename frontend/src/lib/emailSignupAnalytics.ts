import { analyticsConsentGranted, captureAnalytics } from "@/lib/analytics";

const pendingSignupKey = "clearup:pending-email-signup";

export function prepareEmailSignupEvent(): string | null {
  try {
    if (!analyticsConsentGranted()) return null;
    const id = crypto.randomUUID();
    localStorage.setItem(pendingSignupKey, JSON.stringify({
      id,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    }));
    return id;
  } catch {
    return null;
  }
}

function getPendingSignup(id: string | null): { expiresAt: number } | null {
  if (!id) return null;
  try {
    const pending = JSON.parse(localStorage.getItem(pendingSignupKey) ?? "null");
    return pending?.id === id && typeof pending.expiresAt === "number" ? pending : null;
  } catch {
    return null;
  }
}

export function emailVerificationCallbackUrl(origin: string, returnToBuilder: boolean, id: string | null): string {
  const url = new URL("/verify-email", origin);
  url.searchParams.set("verified", "1");
  if (returnToBuilder) url.searchParams.set("next", "builder");
  const pending = getPendingSignup(id);
  if (id && pending && pending.expiresAt > Date.now() && analyticsConsentGranted()) {
    url.searchParams.set("signup_event_id", id);
  }
  return url.toString();
}

function consumeEmailSignupEvent(id: string | null): boolean {
  const pending = getPendingSignup(id);
  if (!pending) return false;
  try {
    localStorage.removeItem(pendingSignupKey);
    return pending.expiresAt > Date.now();
  } catch {
    return false;
  }
}

export function discardEmailSignupEvent(id: string | null): void {
  consumeEmailSignupEvent(id);
}

export function captureVerifiedEmailSignup(id: string | null): void {
  if (consumeEmailSignupEvent(id)) captureAnalytics("signup_completed", { auth_provider: "email" });
}

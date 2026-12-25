import { analyticsConsentGranted, captureAnalytics } from "@/lib/analytics";

const pendingSignupKey = "clearup:pending-email-signup";

type PendingSignup = { id: string; expiresAt: number; emailDigest?: string };

async function digestEmail(email: string): Promise<string | null> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !globalThis.crypto?.subtle) return null;
    const bytes = new TextEncoder().encode(normalizedEmail);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

export async function prepareEmailSignupEvent(email: string): Promise<string | null> {
  try {
    if (!analyticsConsentGranted()) return null;
    const id = crypto.randomUUID();
    const emailDigest = await digestEmail(email);
    if (!analyticsConsentGranted()) return null;
    localStorage.setItem(pendingSignupKey, JSON.stringify({
      id,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      ...(emailDigest && { emailDigest }),
    }));
    return id;
  } catch {
    return null;
  }
}

function readPendingSignup(): PendingSignup | null {
  try {
    const pending = JSON.parse(localStorage.getItem(pendingSignupKey) ?? "null") as PendingSignup | null;
    return pending && typeof pending.id === "string" && typeof pending.expiresAt === "number"
      ? pending
      : null;
  } catch {
    return null;
  }
}

function getPendingSignup(id: string | null): PendingSignup | null {
  const pending = readPendingSignup();
  return pending?.id === id ? pending : null;
}

/** Resolve a same-browser signup ID, matching its email when a digest is available. */
export async function resolvePendingEmailSignupEvent(id: string | null, email: string): Promise<string | null> {
  if (!analyticsConsentGranted()) return null;
  const pending = readPendingSignup();
  if (!pending || pending.expiresAt <= Date.now()) return null;

  if (id) {
    if (pending.id !== id) return null;
    // Older pending records had no digest. Their explicit callback ID remains valid.
    if (!pending.emailDigest) return id;
  }

  const emailDigest = await digestEmail(email);
  if (!analyticsConsentGranted() || !emailDigest) return null;
  return pending.emailDigest === emailDigest ? pending.id : null;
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

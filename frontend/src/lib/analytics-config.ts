// Production collection stays off until the consent and rollout policy is agreed.
export const analyticsEnabled = process.env.NODE_ENV === "development"
  && Boolean(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN && process.env.NEXT_PUBLIC_POSTHOG_HOST);

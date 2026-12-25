import { initializePosthog } from "@/lib/posthog-adapter";
import { sanitizeAnalyticsEvent } from "@/lib/analytics";

initializePosthog(sanitizeAnalyticsEvent);

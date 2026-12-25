# Clearup analytics

PostHog collection currently runs **only in local development** (`NODE_ENV=development`), and only when both `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` and `NEXT_PUBLIC_POSTHOG_HOST` are configured. Production builds do not initialize the SDK, even with these variables set. Production consent and rollout remain a separate decision.

The browser sends directly to PostHog Cloud. MCP is used to inspect data; it is not in the delivery path. Vercel Web Analytics and Speed Insights remain installed during verification.

## Files added or changed

These paths are relative to the repository root. Status describes each batch, so the SDK initialization file was **added** in batch 1–2 and **changed** in batch 3–4. No backend files or database migrations are involved.

### Batch 1–2: SDK setup and connection verification

| Status | File | Purpose |
| --- | --- | --- |
| **Changed** | `frontend/package.json` | SDK dependency you installed: `posthog-js`. |
| **Changed** | `frontend/bun.lock` | Dependency lockfile updated by the SDK installation. |
| **Changed** | `frontend/.env.example` | Documents the optional public project token and ingestion host. Actual `.env` files were not read or edited. |
| **Added** | `frontend/src/instrumentation-client.ts` | Initializes the browser SDK; initially included the temporary connection-test trigger. |

### Batch 3–4: Pageviews, identity, and action markers

| Status | File | Purpose |
| --- | --- | --- |
| **Added** | `frontend/src/lib/analytics.ts` | Shared event capture, local-only gate, identity/reset handling, route normalization, and outgoing data filter. |
| **Added** | `frontend/src/components/AnalyticsTracker.tsx` | Tracks eligible navigation and builder entry after auth settles; synchronizes sign-in/logout identity. |
| **Added** | `frontend/src/components/MerchantLink.tsx` | Records merchant clicks while preserving normal link navigation. |
| **Changed** | `frontend/src/instrumentation-client.ts` | Uses the shared gate/filter, enables local test identity persistence, and removes the temporary test trigger. |
| **Changed** | `frontend/src/app/layout.tsx` | Mounts `AnalyticsTracker` inside the existing region provider. |
| **Changed** | `frontend/src/hooks/useBuilderRoutine.ts` | Marks newly committed product additions, excluding initial draft hydration. |
| **Changed** | `frontend/src/app/(main)/builder/page.tsx` | Marks a routine creation after a successful server save. |
| **Changed** | `frontend/src/components/routine/RoutineActions.tsx` | Marks routine views and successful copies to the builder. |
| **Changed** | `frontend/src/components/routine/RoutineSharePanel.tsx` | Marks prepared-image download handoffs and successful native shares. |
| **Changed** | `frontend/src/components/product/ProductClient.tsx` | Uses `MerchantLink` for product merchant links. |
| **Changed** | `frontend/src/app/(main)/routine/[id]/page.tsx` | Uses `MerchantLink` for mobile/desktop merchant links and supplies owner identity to routine actions. |
| **Added** | `frontend/tests/analytics.test.js` | Checks privacy filtering, sanitized paths, disabled production initialization, identity resets, and capture failure isolation. |
| **Added** | `docs/features/analytics.md` | Documents the implementation, event meanings, and remaining rollout decisions. |
| **Changed** | `docs/VC-shipping-plan.md` | Updates analytics status to local implementation with production collection disabled. |

## Tracking behavior

`src/instrumentation-client.ts` initializes the SDK once. `src/lib/analytics.ts` owns the environment gate, identity handling, allowed events and properties, and the send-boundary filter. `AnalyticsTracker` synchronizes identity after auth settles. Product and routine views wait for the tracker to be ready. Query-only filter changes and React effect replays do not add pageviews. Public detail paths use templates with identifiers removed; account/admin/auth/unknown routes are excluded.

PostHog keeps its analytics identity in memory. Guests can be linked across in-app navigation, and a full page reload starts a new guest identity. Signed-in sessions use the internal account ID for retention metrics, and sign-out or account switching resets the SDK identity. When PostHog is enabled, collection starts on by default and visitors can turn it off in **Your Privacy Choices** on `/privacy`. PostHog stores that choice in the browser's local storage, separate from the builder draft. Turning collection off prevents new events from being captured. Requests already queued or in flight can still finish. Automatic interactions, replay, heatmaps, web vitals, exceptions, campaign capture, and referrer capture remain disabled.

| Event | Trigger |
| --- | --- |
| `$pageview` | Initial eligible page or pathname navigation, with a sanitized URL and route template. |
| `builder_entered` | Eligible navigation into the builder. |
| `product_added` | New catalog or custom product appears in the committed builder draft; initial hydration and copied drafts are excluded. |
| `routine_created` | Server save succeeds; the same returned routine ID is counted once per builder mount. |
| `routine_exported_png` | Prepared image download is handed to the browser, or native share resolves successfully. Includes product count and actual column layout. |
| `routine_viewed` | An existing routine's actions mount after auth resolves. Includes own/other relationship and featured status. Only featured routines include their public editorial title. |
| `routine_copied_to_builder` | Draft storage writes complete successfully, including confirmed replacement. |
| `merchant_link_clicked` | Normal/keyboard or middle-click on a product or routine merchant link. Includes merchant name, currency, and page surface. |
| `product_viewed` | Product details mount after auth resolves. Includes the public product ID. |
| `routine_link_copied` | The browser confirms a routine link was copied. Includes page surface and whether the visitor owns the routine. |
| `catalog_search_empty` | The current catalog search completes successfully with zero results. Includes surface and selected category, when applicable. |
| `signup_completed` | Email verification for a new registration or Better Auth's first-time Google signup callback completes. Includes only the provider as signup-specific data. |

Events include version, selected region, guest/authenticated state, and relevant properties such as surface, item kind, product count, export method, and own/other relationship. Search text, private routine titles, notes, emails, URL query strings, and full referrers are excluded.

Verify with an unblocked normal browser against the intended test project. Automated browsers may be filtered by PostHog. The batch-one `clearup:posthog-test` trigger has been removed; use the real actions above. Do not enable production collection before reviewing consent, retention, the privacy policy, and environment-specific project configuration.

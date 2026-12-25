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

`src/instrumentation-client.ts` initializes the SDK once. `src/lib/analytics.ts` owns the environment gate, identity handling, allowed events and properties, and the send-boundary filter. `AnalyticsTracker` records navigation after auth settles; query-only filter changes and React effect replays do not add pageviews. Public detail paths use templates with identifiers removed; account/admin/auth/unknown routes are excluded.

Signed-in test sessions use the internal account ID, with no email or display name. Logout or account switching resets the previous identity. Local test identity persists in localStorage; unavailable storage or blocked analytics must not interrupt normal app actions. Automatic interactions, replay, heatmaps, web vitals, exceptions, campaign capture, and referrer capture remain disabled. Unapproved events, automatic person properties, and non-allowlisted properties are stripped before sending.

| Event | Trigger |
| --- | --- |
| `$pageview` | Initial eligible page or pathname navigation, with a sanitized URL and route template. |
| `builder_entered` | Eligible navigation into the builder. |
| `product_added` | New catalog or custom product appears in the committed builder draft; initial hydration and copied drafts are excluded. |
| `routine_created` | Server save succeeds; the same returned routine ID is counted once per builder mount. |
| `routine_exported_png` | Prepared image download is handed to the browser, or native share resolves successfully. Canceled/failed shares and previews are excluded; this does not prove a save or post. |
| `routine_viewed` | An existing routine's actions mount after auth resolves; includes own/other relationship without sending the routine ID. |
| `routine_copied_to_builder` | Draft storage writes complete successfully, including confirmed replacement. |
| `merchant_link_clicked` | Normal/keyboard or middle-click on a product/routine merchant link; tracking never blocks navigation. |

Events include version, selected region, guest/authenticated state, and relevant bounded properties such as surface, item kind, product count, export method, and own/other relationship. They exclude routine/product text, skin tags, notes, emails, raw detail IDs, URL query strings/fragments, and full referrers.

Verify with an unblocked normal browser against the intended test project. Automated browsers may be filtered by PostHog. The batch-one `clearup:posthog-test` trigger has been removed; use the real actions above. Do not enable production collection before reviewing consent, retention, the privacy policy, and environment-specific project configuration.

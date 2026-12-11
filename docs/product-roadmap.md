# Clearup product roadmap

Planning draft — December 1, 2026. No feature implementation is approved by this document.

## Direction

Build toward **“Find a routine you understand, learn from real experiences, and compare where to buy it.”** This connects the existing catalog, builder, community routines, and merchant offers to a plausible business model.

Product input is necessary infrastructure. By itself, a larger catalog is an uncertain reason to choose Clearup. My recommendation is to make a smaller, reliable catalog useful from discovery through purchase before expanding into a full social network. This is a product hypothesis, not a claim that we have validated demand or surveyed every competitor.

The strongest proposed distinction is the connection between structured routines, contextual experiences, and merchant comparison. A generic feed or chatbot would be easier to add than to make compelling. Feature count also does not make the application complete: freshness, trust, repeat usage, and moderation remain ongoing work.

Assumptions: one primary developer; limited moderation capacity; affiliate revenue is the initial business model. Choose the first buyer country and currency before implementing purchase comparisons.

## Recommended ranking

Effort is relative to this repo, not a delivery estimate. Order balances usefulness, revenue learning, dependencies, and ongoing workload.

| Rank | Feature                             | First useful release                                                                      | Effort / continuing cost                | Reason                                                                    |
| ---- | ----------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------- |
| 1    | Affiliate purchasing foundation     | One approved merchant, clear disclosure, valid tracked links, aggregate click measurement | Medium / partner and price upkeep       | Tests the stated business goal using existing offers                      |
| 2    | Product sorting                     | Price ascending/descending; rating once its source is clear                               | Small–medium / offer freshness          | Immediate improvement to catalog decisions                                |
| 3    | Managed product reviews             | One 1–5 rating plus text per account/product; approval queue                              | Medium / recurring moderation           | Adds useful context and supports trustworthy local ratings                |
| 4    | Public profiles and routine stories | Public bio/routines, chronological posts, product/routine links, one image                | Large / moderation and storage          | Builds on routines and reviews; gives users something meaningful to share |
| 5    | Evidence-backed routine cautions    | A small reviewed set of ingredient cautions in the builder                                | Medium–large / expert review            | Potentially distinctive, but accuracy depends on data and careful claims  |
| 6    | Catalog-grounded AI assistance      | Product Q&A, then constrained recommendations                                             | Medium–large / inference and evaluation | Benefits from the structured data and trust work above                    |

Dependency exceptions: affiliate applications can begin while sorting is built. Ingredient normalization and expert review can start early; move cautions ahead of social stories if builder research shows that confusion is the main problem. Rating sorting need not wait for native reviews if existing ratings have an identifiable, consistently usable source.

## What already exists

- Catalog filters and server pagination; listing queries order by name and ID in `backend/src/repositories/productRepository.ts`.
- Product `averageRating` and `reviewCount` fields, already displayed on product pages. Their presence does **not** establish that they represent Clearup reviews. Trace import/source ownership before adding another aggregate.
- Merchant offers with URL, price, stock, shipping text, and `lastUpdated`. `frontend/src/lib/products.ts` chooses the lowest finite price; the offer model has no explicit currency. A global price comparison needs stronger semantics.
- Routine sharing, community discovery, per-product AM/PM notes, and account profile/preferences pages.
- Working avatar uploads using existing R2 storage and image validation. Reuse the approach for posts, with separate limits and moderation; a 256px avatar pipeline is not sufficient for story images.
- Admin content/users/import tools and cookie-session authorization. These provide patterns, but do not constitute a review or post moderation system.

## Ordered implementation slices

### 1. Make merchant links a measurable revenue experiment

Start with one merchant serving the initial country. [YesStyle lists publisher affiliate networks](https://www.yesstyle.com/en/affiliate-program.html); [Sephora directs applicants to Rakuten Advertising](https://www.sephora.com/beauty/affiliates). Availability is not acceptance: confirm country eligibility, permitted comparison/deep-link behavior, data/image rights, attribution, returns, and actual rates in the accepted agreement. A scraped merchant URL alone earns no commission, and some sources may never offer a suitable program.

Preserve canonical offer URLs. Add optional affiliate destinations and merchant program metadata only after confirming the partner format. Show a plain disclosure near purchase links; [FTC guidance](https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking) explains why compensation must be clear. Check rules for the selected launch jurisdiction as part of launch planning. Keep price ordering independent of commission.

Touch points: `backend/src/models/{Merchant,ProductMerchant}.ts`, a numbered migration, `backend/src/repositories/{MerchantRepository,ProductMerchantRepository}.ts`, `backend/src/services/MerchantService.ts`, route/controller counterparts, `frontend/src/lib/products.ts`, `frontend/src/types/product.ts`, and offer rendering under `frontend/src/components/product/`.

If a redirect endpoint is needed, propose `GET /api/offers/:id/go`: look up a stored offer and allowlisted partner destination server-side; never accept an arbitrary destination query. Keep navigation working if aggregate click recording fails. Do not collect user identity just to count clicks. Affiliate network reports, not click totals, establish conversions and payable commission.

Schema: optional program/destination fields; aggregate daily click counts if needed. Keep partner credentials server-side. Admin-only program edits use existing session and mutation guards. Retain existing offer rows.

### 2. Sort the full result set consistently

Propose `sort=name_asc|price_asc|price_desc|rating_desc` on catalog listing endpoints, validated against an allowlist. Order in the repository **before** limit/offset, with product ID as the final tie-breaker. Sort changes reset page 1 and survive URL sharing/back navigation.

Define price as the cheapest eligible offer in the selected market/currency. Exclude unknown prices and unavailable offers; place products without eligible prices last in both directions. Define stale-offer handling and display its basis. Say whether shipping/tax is excluded. Avoid comparing different sizes as equivalent value. Establish currency from verified source data; do not assign an assumed currency to historical prices. If all usable offers are verified to share one currency, ship that restricted comparison first without adding foreign exchange infrastructure.

Trace existing rating provenance. Label retailer ratings separately from Clearup ratings; do not combine averages without compatible source counts and usage rights. For local ratings, use published reviews only, display counts, place unrated products last, and use review count as a tie-breaker before ID. Add a minimum-count filter later if sparse ratings make rankings unhelpful.

Files: `backend/src/{routes/productRoutes.ts,controllers/productController.ts,services/ProductService.ts,repositories/productRepository.ts,lib/productFilterQuery.ts,types/product.ts}`; frontend `lib/{products,productCatalogUrl,productListFilters}.ts`, product/filter types, and `components/products/ProductListClient.tsx` plus filter controls. Return the same effective price/rating basis used for sorting so cards and order agree. Currency/source fields require a migration if absent.

### 3. Add reviews with moderation from the first release

Use a review, not an open comment thread: rating, text, optional self-described skin type and usage duration. One account/product record, editable by its owner. No images, replies, or verified-purchase badge initially. Affiliate outbound clicks do not verify a purchase.

Proposed model: `ProductReview` with user/product references, rating, text, timestamps, `pending|published|rejected|hidden` status, and moderation reason. Add uniqueness and rating constraints. Preserve records when hiding/rejecting. Keep edits pending until approved; recompute local aggregates transactionally from published records. Keep imported rating fields separate. Define account removal/anonymization behavior explicitly without adding cascading row deletion.

Proposed API: public `GET /api/products/:id/reviews`, authenticated owner create/update/hide operations, and admin queue/moderation operations. Return public DTOs without emails or moderation internals. Add ownership checks, mutation headers, write limits, reporting, pagination, and an admin queue before enabling submissions. Negative experiences are valid; moderation should address abuse, spam, privacy, and unsupported claims rather than sentiment.

Add the model and corresponding route/controller/service/repository files; update `backend/src/associations.ts`, product response types, `frontend/src/lib/`, product detail components, and `frontend/src/app/admin/content/page.tsx` or a dedicated review page. Measure pending queue age and useful published reviews, not just submission volume.

### 4. Build public identity, then routine stories

First ship an opt-in public profile with display name, avatar, short bio, and public routines. Use a separate application `UserProfile` model rather than redefining Better Auth tables. Keep preferences private and expose an explicit public DTO. Decide stable public ID versus unique handle, visibility defaults, and retention before migration.

Then add `Post`, `PostProduct`, `PostRoutine`, and image metadata as needed: text, one image, and links to existing entities. Put chronological posts on profiles and a simple community page. Keep linked routine/product behavior explicit when content becomes unavailable. Posts should not accidentally reveal private content or imply that an edited routine is an unchanged historical record.

Reuse `backend/src/{controllers/AvatarController.ts,services/AvatarService.ts,lib/r2.ts}` as references for authenticated, bounded uploads. Re-encode images and strip metadata, validate content, keep pending media inaccessible until publish, and support reporting/hiding. Define limits for upload bytes, pixels, posting frequency, and storage. Use plain text or sanitized content. Retain database records when hiding content; any row deletion needs separate approval.

Add the social backend layers, public profile/post API clients and types, new public profile routes, post editor/cards, and moderation UI. Defer follows, DMs, nested comments, notifications, video, and algorithmic feeds. Validate that people actually publish and share stories before expanding the network.

### 5. Introduce ingredient cautions as reviewed rules

Do not encode “salicylic acid deactivates retinol” as a universal rule. [MedlinePlus warns about irritation when salicylic acid is combined with certain topical products, including tretinoin](https://medlineplus.gov/druginfo/meds/a607072.html). This supports a specific caution, not a claim that every retinol formulation is chemically deactivated. Formulation, strength, frequency, and individual tolerance limit what ingredient lists can establish.

Begin with reviewed ingredient aliases and explicit product-to-ingredient mappings. Unknown data means “unable to assess,” never “safe.” Keep cautions distinct from proven incompatibility; consider AM/PM placement, rinse-off versus leave-on, duplicate actives, and missing concentration. Do not block saving routines.

Propose `Ingredient`, `ProductIngredient`, and versioned `CompatibilityRule` records with source, reviewed copy, severity, scope, and review date. Obtain qualified review before publishing health-related rules. Add a read-only routine assessment contract returning product pairs, reasons, sources, and data limitations. Implement a deterministic service and repository; render explanations in builder/routine views. AI must not invent or override these rules.

### 6. Prototype AI narrowly, then decide whether to launch

Use the Google subscription to explore prompts and product explanations with non-sensitive examples. Do not assume it funds public chatbot traffic: Google's [consumer plan](https://support.google.com/googleone/answer/16476811?hl=en) and [Gemini API billing](https://aistudio.google.com/docs/billing) have separate usage arrangements. Verify any account-specific credits in the API project before budgeting; no paid API account was inspected here.

Start with “Ask about this product,” supplied with catalog facts and approved explanations. Add recommendations only after deterministic filters select eligible catalog items by budget, availability, and stated preferences. Return real product IDs and source links, validate outputs, and fetch prices normally. Exclude commission from recommendation relevance. Ordinary database search is enough initially; no vector database or agent framework is required.

Propose authenticated `POST /api/assistant` behind the existing mutation header, with bounded messages/context, per-user and global quotas, timeouts, a real application spend ceiling, and a feature switch. Keep API keys server-side, treat reviews/product text as untrusted input, minimize logging, and avoid storing chats initially. Add a backend controller/service with a small provider adapter and a frontend API client/chat panel. Ask before any new dependency.

Launch gates include intended audience and permitted scope: [Gemini API terms](https://aistudio.google.com/docs/terms) restrict under-18 access and medical advice, and describe different unpaid-service data handling. Keep the feature to catalog education/shopping; resolve provider suitability before exposing it to Clearup's audience. Evaluate missing facts, invented products, prompt injection, budget failures, and unsupported health claims against a fixed example set. Ship only if it improves decisions over filters and product pages.

## What would demonstrate progress?

Track a simple funnel: catalog/product visit → routine save/share → merchant click → network-attributed approved sale. Also measure returning routine users, coverage of fresh eligible offers, review queue age, and later story creation and AI cost per useful answer. Set numeric targets after collecting a baseline; traffic and conversion data were not reviewed for this plan.

Illustrative economics only: 1,000 merchant clicks × 3% purchase conversion × $40 eligible basket × 5% commission = $60 gross commission, before reversals and costs. These are invented inputs, not partner terms or a forecast. The lesson is to validate qualified purchase intent and attribution before paying for a large AI feature.

Keep product ingestion focused on accurate products/variants, ingredients, market/currency, fresh offers, and the products needed for compelling routines. Expanding breadth is useful when users cannot complete a routine or comparison; raw catalog count alone is a weak success metric.

## Decisions and verification before implementation

### Separate PR: created-routine price fetch failures

The created-routines page (`frontend/src/app/(main)/profile/created-routines/page.tsx`) ignores errors returned by the shared merchant-offer fetcher. Routines and products still appear, but failed price requests are treated as empty offers, producing missing prices or understated partial totals without a retry notice.

- Preserve successfully loaded prices for the current region; never retain prices from another region.
- Show a price-fetch error notice and a manual Retry button that requests only failed product IDs. Avoid automatic retries initially.
- Reuse the shared offer cache and cooldown. On HTTP 429, honor `Retry-After` and disable Retry until the cooldown expires; retries still consume the existing backend rate-limit budget.
- Verify partial batch failures, retry recovery, region changes, and 429 cooldowns. Handle aborted requests without reporting them as failures.

This is deferred to a separate PR; it is not implemented by the regional pricing changes.

Choose the initial buyer market/currency, first affiliate partner, rating provenance, moderation owner/capacity, public-profile defaults, and AI audience/budget. Each slice should get a short implementation plan before edits; no need to commit to the entire roadmap now.

All schema additions use numbered, idempotent Umzug migrations with up/down and the existing `backend/src/migrations/index.ts` discovery mechanism. Do not redefine Better Auth tables or delete existing rows. Follow routes → controllers → services → repositories → models; only repositories query Sequelize. Frontend mutations use `cache: "no-store"` and `mutationHeaders()`, and reads retain the appropriate cache tiers/invalidation.

For implementation, run backend build, frontend lint/build from their package directories. Manually check sorting across pages and browser history, missing/stale offers, rating provenance, owner/admin authorization, moderation visibility, upload rejection, and failed external-service behavior for the relevant slice. Use a local database for migration checks without destructive data operations. This documentation-only change does not require application builds.

**Recommended next release:** a trustworthy shopping slice—one approved affiliate merchant plus consistent price sorting. Then reviews. Treat public profiles/stories as the next retention experiment, with ingredient cautions and AI gated by evidence and data quality.

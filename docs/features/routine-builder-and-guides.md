# Routine builder & community guides

Routines are the core domain object: a named collection of products in skincare step order, optionally tagged by skin type and shared publicly as a **guide**.

## Data model

```
User 1──* Routine *──* Product
              │
              └── RoutineProduct (join: order, notes, snapshot fields)
```

- **`Routine`** — `name`, `description` (often JSON notes), `userId`, `skinTypeTags[]`.
- **`RoutineProduct`** — links a catalog product or stores a custom item's brand/name, category, and optional user-entered price/currency. Catalog prices are resolved live via merchant offers. Builder and saved-routine estimates include matching-currency custom prices; custom items remain visible in public details and previews.
- **`featured_routines`** — admin-curated subset surfaced on the home page (`FeaturedRoutine` model).

Deleting a user cascades to their routines.

## Routine builder (client-first)

**Route:** `/builder` (`frontend/src/app/(main)/builder/page.tsx`)

The builder is primarily **client-side** until the user saves:

| Concern | Implementation |
|---------|----------------|
| Slot layout | Fixed categories: cleanser, toner, essence, serum, eyecare, moisturizer, sunscreen, other |
| Persistence (draft) | `localStorage` key `builder-routine` via `useBuilderRoutine` |
| Notes | `useBuilderNotes` — per-step notes, also local until save |
| Merchant preview | Reuses recent catalog offers; fetches missing/expired offers in batches, then selects the lowest `product_merchant` price |
| Save | Requires login; opens `SaveRoutineModal`, then `POST /api/routines` + bulk product attach |

Skin type tags on save use `RoutineSkinTypeTagPicker` and are stored on the routine record.

After save, users get a shareable URL: `/routine/[id]`.

Signed-in users can select **“Don’t see your product?”** to add a custom product with brand, name, category, and optional whole-product price/currency. Custom items use the Clearup bottle placeholder and support editing, removal, and optional AM/PM notes. UUID draft IDs keep same-name items independent, while existing numeric catalog drafts/notes remain compatible. Drafts survive refresh, and failed saves retain all items and notes. Routines are limited to 20 items.

Custom prices are labelled user-entered. Only amounts matching the shopping currency contribute to the builder's estimate; other currencies remain visible separately, are excluded without conversion, and leave the total partial. Unpriced items show “-”. Custom items never enter merchant-offer requests.

The bulk-create API saves review submissions atomically with the routine; adding or editing an unsaved draft never submits anything. Saved pages render custom items and allow authorized AM/PM note editing by routine-item ID. Admins can review, dismiss/restore, and export suggestions from `/admin/catalog-submissions`, without linking or changing routine items. See the [backend routine module](../../backend/docs/modules/routine.md#custom-items-in-bulk-creation) for the payload and current endpoint restrictions.

### Builder hook API (`useBuilderRoutine`)

- `addProductToSlot(category, product)` — supports multiple products per slot (migrated from older single-product shape).
- `removeProductFromSlot`, `clearRoutine`
- Auto-save to `localStorage` after hydration

The builder shares the catalog's browser offer cache (60 seconds, at most 200 products), partitioned by region. Changing region reloads draft offers for that market and hides prices from the previously selected market while the new lookup is pending. A successful empty offer result clears an unavailable price; failed requests retain prices only when they belong to the current region. Routine totals show partial sums and the number of products without a regional price.

## Viewing a routine

**Route:** `/routine/[id]`

The title, author, and description sit together beside a compact pricing/actions column on desktop. Mobile shows the description before pricing and the Share routine button. Empty descriptions are hidden from viewers, with an Add description action for owners. The product grid continues to match the builder, and AM/PM order remains in the notes section.

**Share routine** opens one Spec Sheet preview with independent palette and layout controls. It starts on Normal + Compact. Download image saves the complete PNG, and Share image opens the device’s native share sheet when it supports PNG files. Copy routine link remains available in the panel. The No prices layout has no amounts or totals.

**Copy to builder** in the routine actions menu creates an editable local draft, including for guests. Replacing an existing draft requires confirmation. The builder loads offers for the recipient’s region. Saving requires sign-in and creates a separate routine.

Server/client code loads:

- `GET /api/routines/id/:id` — routine metadata
- `GET /api/routines/id/:id/products` — products in the routine
- Batched merchant offers via `getMerchantOffersByProductIds` (6h revalidate on server fetches)

Displayed prices favor the **lowest eligible merchant offer** for the selected region per product (`pickLowestPriceOffer`), consistent with the builder. Unknown historical offers are excluded. Guide totals combine those regional offers with matching-currency user-entered custom prices; price-range filters include routines only when every linked product has a price in that region, so partial totals are not compared as complete totals.

## Community guides

**Route:** `/routines`

Public, read-only listing of routines from **registered** authors (server-filtered).

**API:** `GET /api/routines/guides`

Query params (see `GuidesFilters`):

- `tags` — skin type filter (parsed via `routineSkinTypeTags`)
- `minPrice` / `maxPrice` — lower/upper bounds on routine total
- `limit` / `offset` — pagination (24 per page in UI)

The endpoint returns `{ routines, total }`, where `total` counts registered-author routines matching the same skin-type and price filters, independent of the requested offset. Results are ordered newest first, with routine ID as a tie-breaker so unchanged results stay consistent across pages. Limits and offsets must be safe integers; limits are bounded to 1–50 and offsets must be nonnegative.

The response envelope replaces the previous bare array, so the API and frontend must be deployed together. No database migration is required.

The listing uses numbered URL pages, omits `page=1`, preserves filters, and redirects requests beyond the last page to a valid page. Changing filters resets to page 1. Failed requests show an error and retry action rather than an empty-results message.

Pagination shares the Products design: 44px minimum touch targets, up to three nearby page numbers and arrow controls on phones, and first/last pages with ellipses on larger screens. Navigation shows visible loading feedback and blocks duplicate page requests. Successful user-initiated page changes focus and scroll to the results heading below the fixed header; initial loads, filter edits, and browser history navigation keep their existing behavior.

## Featured routines (home)

**API:** `GET /api/routines/featured` (public)

**Admin:** `GET/POST/DELETE /api/routines/admin/featured/:id`

Admins curate featured guides at `/admin/content` (`ContentGuidesClient`), with a cap enforced in the UI (`FEATURED_CAP`).

## Authenticated user routines

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `GET /api/routines/me` | Yes | Current user's routines |
| `GET /api/routines/user/:userId` | Yes | Specific user (owner-oriented) |
| `POST /api/routines` | Yes | Create routine |
| `POST /api/routines/bulk` | Yes | Attach many products at once |
| `PUT /api/routines/id/:id` | Yes | Update metadata |
| `DELETE /api/routines/id/:id` | Yes | Delete |
| `POST /api/routines/id/:id/products` | Yes | Add product to routine |
| `PUT/DELETE /api/routines/products/:id` | Yes | Update/remove join row |

Routine creation is rate-limited (10 per hour per IP) to reduce abuse. Routine creation and merchant creation share this fixed-window budget. Routine updates and deletes allow 60 requests per IP per 15 minutes.

## Profile pages

Under `/profile/`:

- **Saved routines** — bookmarks/favorites (UI layer; confirm against current API usage in `saved-routines/page.tsx`)
- **Created routines** — lists routines owned by the signed-in user

## Design notes

- **Live vs copied pricing:** Routines reference product IDs; merchant prices are fetched at read time so offer changes propagate without duplicating catalog rows.
- **Live category:** Display and slot grouping use `products.category` from the join (see `effectiveRoutineProductCategory`). `routine_products.category` is a denormalized snapshot kept in sync on save/attach and when catalog category changes (CSV / product update). Builder `localStorage` drafts are temporary and are not auto-migrated.
- **Bulk attach:** Preferred over many single-product POSTs when saving from the builder.
- **Comments:** A `Comment` model exists in the codebase but is not wired into the main guides flow yet.

## Related files

| Area | Path |
|------|------|
| API service | `backend/src/services/RoutineService.ts` |
| Routes | `backend/src/routes/routineRoutes.ts` |
| Frontend API | `frontend/src/lib/routines.ts` |
| Types | `frontend/src/types/routine.ts`, `backend/src/types/routine.ts` |
| Module doc | `backend/docs/modules/routine.md` |

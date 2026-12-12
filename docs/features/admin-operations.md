# Admin operations

Admin features live under `/admin` on the frontend and behind `requireAdmin` on the API. Access requires a Better Auth session whose effective role is `admin` (DB role or `ADMIN_EMAILS` whitelist).

## Access control

```
Request → requireAuth → load session
                    → hydrate role from DB if needed
                    → ADMIN_EMAILS match? promote/persist admin
         → requireAdmin → 403 if role !== "admin"
```

Frontend gate: `frontend/src/app/admin/layout.tsx` redirects to `/login` or `/` before rendering admin chrome (`AdminSidebar`, `AdminHeader`).

## Admin routes (UI)

| Path | Purpose |
|------|---------|
| `/admin/dashboard` | Separate user/routine line charts with 7/30/90-day ranges, period comparisons, and lifetime totals |
| `/admin/content` | Find routines by ID/URL, preview homepage cards, and save the featured selection/order |
| `/admin/catalog-submissions` | Review custom product suggestions, dismiss/restore, and export tracking ID/brand/name CSV |
| `/admin/imports` | Product initialization, merchant offer import, and price refresh CSV controls |
| `/admin/users` | Searchable user directory, account restrictions, and routine links |

## Admin API (summary)

| Endpoint | Purpose |
|----------|---------|
| `GET /api/routines/admin/stats?days=30` | Dashboard time series and previous-period counts (integer 7–90; default 30) |
| `GET /api/routines/admin/featured` | Active featured routines in homepage order |
| `GET /api/routines/admin/featured/candidate/:id` | Preview one routine before featuring |
| `PUT /api/routines/admin/featured` | Atomically save `{ routineIds: number[] }` in display order (max 20, unique IDs) |
| `POST /api/routines/admin/featured/:id` | Feature a guide |
| `DELETE /api/routines/admin/featured/:id` | Unfeature |
| `GET /api/catalog-submissions?status=pending&limit=50&offset=0` | Paginated grouped product review queue with status counts |
| `POST /api/catalog-submissions/export` | Export selected groups `{ ids }` as tracking ID/brand/name CSV without changing status |
| `PATCH /api/catalog-submissions/status` | Set selected groups `{ ids, status }` to pending, researching, needs_research, completed, or dismissed |
| `GET /api/users/admin` | Paginated users with `search`, `role`, `verified`, and account `status` filters and routine counts |
| `POST /api/users/me/activity` | Record the signed-in account’s app activity; authenticated, mutation header required |
| `PATCH /api/users/admin/:userId/moderation` | Suspend, permanently ban, or restore a non-admin account; requires a reason for restrictions |
| `GET /api/products/admin/imports` | Paginated import history |
| `GET /api/products/admin/imports/:id` | Persisted import summary |
| `GET /api/products/admin/imports/:id/issues` | Paginated row issues |
| `GET /api/products/admin/imports/:id/report` | Full JSON report download |
| Product POST/PUT/DELETE, `/api/products/admin/import/csv`, `/offers`, `/prices` | Catalog management and imports |
| `/api/merchant` POST/PUT/DELETE | Merchant master data |

All of the above require an admin session cookie on fetch (`credentials: "include"` in `frontend/src/lib/admin-server.ts` and routine admin helpers).

## Featured content workflow

1. Community publishes routines (saved guides).
2. Admin opens **Featured routines**, looks up an ID or routine URL, and previews the same card used on the homepage.
3. Add/remove and Move earlier/later edit a local draft (max 20). Save changes publishes the complete ordered selection; Discard edits restores the saved selection.
4. Home page `FeaturedRoutinesSection` loads `GET /api/routines/featured`. Successful editor saves invalidate the tagged frontend cache immediately.

Migration `012-featured-routine-order-active.ts` adds `position` and `isActive` to `featured_routines` and backfills the existing order. Removal marks membership inactive; rows are retained. Bulk saves and legacy add/remove calls share a PostgreSQL advisory transaction lock. A full editor save replaces the active selection atomically; concurrent full saves use the last committed selection.

## User directory

`GET /api/users/admin` accepts `limit` (1–100), `offset` (0–10,000,000), `search` (up to 100 characters), `role` (`user`/`admin`), `verified` (`true`/`false`), and `status` (`active`, `suspended`, or `banned`). Search matches ID/name/email case-insensitively; SQL LIKE metacharacters are treated literally. Results include effective account status, restriction reason/expiry, and a routine count without separate per-user requests. Expired suspensions are treated as active without a cleanup job.

The moderation endpoint accepts `{ action: "suspend", durationDays: 1 | 7 | 30, reason }`, `{ action: "ban", reason }`, or `{ action: "restore" }`. It locks and reads the target user inside the transaction, validates the current role and admin email protection, then updates the restriction and sets all target sessions to expire. The row lock prevents concurrent role changes between validation and the update. It rejects self-targeting, missing users, database admins, and `ADMIN_EMAILS` accounts. Restore clears all restriction fields. The endpoint records actor, target, action, and expiry in security audit logs. Better Auth's direct ban/unban endpoints and moderation-field writes through `admin/update-user` are blocked so restrictions use this audited path.

The UI preserves filters in pagination URLs and opens account details without navigating away. Details include a copyable ID, full UTC creation timestamp, status, and lazily loaded routine links. Phone cards and desktop tables share the same data. The users page no longer fetches dashboard analytics. The list, phone cards, and user details show Last active from the app-owned activity record, or “Not recorded yet” when no record exists. Refresh reloads data without changing the selected filters or page and recalculates relative activity labels even when timestamps are unchanged.

### Last active

`user_activity` stores the last recorded app activity separately from Better Auth’s session tables. The activity endpoint takes the account ID from the authenticated session and assigns server time; clients cannot report another account or choose a timestamp. Existing users are not backfilled from session or login timestamps. Migration `016-user-activity.ts` creates this app-owned table and retains it on rollback. Account IDs are retained without a foreign key so account deletion remains supported without deleting activity rows; the admin directory only displays records for existing users.

The frontend records visible-page navigation and trusted user interactions, with requests throttled to once every five minutes per account in that tab. There is no continuous timer. A conditional database upsert also limits writes to once per five minutes per account, including concurrent requests from multiple tabs. Failed reports do not interrupt normal app use.

Admin user reads include nullable `lastActiveAt`. The UI shows a relative time with an exact UTC timestamp, or “Not recorded yet”. This means last recorded app use, not online presence; the timestamp can lag activity by the throttle window and does not advance merely because a tab or session remains open.

## Imports & catalog maintenance

The imports page is built for operational reality: scrapers hit heterogeneous retailer HTML, so imports can partially fail.

Typical flow:

1. Initialize catalog products with the product CSV, including its initial merchant link when `url`, `merchant`, and a positive price are supplied; or create products in the client. A blank merchant defaults to YesStyle.
2. Import matched rows from a reviewed merchant master to add offers to existing products.
3. Refresh prices and stock from `brand,name,price,merchant,stock` CSVs. Refreshes require an existing offer and preserve its link.
4. Review the persisted summary and row issues in **Imports**; correct the source CSV and re-run as needed.

### Import reports

Migration `013-persist-import-reports.ts` adds `import_runs` and `import_issues`. A run is created before catalog writes. Row issues are saved during processing, with the brand/name, logical record number, physical source line range, processing stage, outcome, code, and reason. Reports retain every issue; pagination limits the display, and the JSON download contains the complete issue list. Report tables are retained on migration rollback and are not tied to account deletion.

Record numbers start at 1 after the header. Physical line numbers include the header, blank lines and newlines inside quoted fields. Invalid quoting, duplicate/empty headers and mismatched field counts are reported explicitly. Upload and paste handling preserve those line offsets.

Created/updated counts describe writes; a row can also have partial success when a later offer or price-sync step fails. Such a row must not be interpreted as wholly unwritten. Report-storage failure stops processing, and Pino diagnostics correlate the run and request IDs. See [backend logging](../backend-logging.md).

`reportComplete` distinguishes a finished report from an interrupted one. Incomplete reports do not present default-zero counters as final totals: some catalog writes may already have succeeded. The UI provides retry for failed report reads and a separate JSON download containing all issues. Admin reads accept `limit` (1–100) and a nonnegative integer `offset`; missing reports return 404.

Raw CSV uploads and paste requests use `text/csv`, the mutation header, and an encoded filename header (`x-import-filename`). The raw-body size limit is 15 MB. Legacy JSON wrappers still pass through the global JSON parser's smaller limit. Blank uploads fail input validation; header-only and malformed CSV attempts produce reports. The decoded CSV source text is retained in PostgreSQL with its import job; it is not exposed by report endpoints.

Imports return HTTP 202 after saving the upload, then run asynchronously inside the API process. The UI polls for provisional progress and the final report. Unfinished jobs are marked `needs_review` after a server restart and are not automatically replayed. See [the data import pipeline](../dataimport.md) for execution, shutdown, and manual reimport behavior.

## Dashboard stats

`GET /api/routines/admin/stats` returns lifetime totals, a zero-filled daily series, selected-period and preceding-period counts, and top contributors. The selected window covers completed UTC days, excluding today; repository grouping and query boundaries use UTC. Invalid day counts return 400. The API retains support for integer ranges such as 14 days for compatibility.

The dashboard defaults to 30 days and stores its 7/30/90-day selection in `?days=`. Refresh reloads dashboard data while preserving the range and chart mode; neither dashboard nor users refresh automatically. A shared Daily/Cumulative control uses `mode=daily` (default) or `mode=cumulative` in the URL and preserves the selected date range. Cumulative values are running sums within that range, starting from zero before its first day; they exclude earlier activity and today’s partial UTC day. Lifetime cards and period comparisons do not change with chart mode. Line charts support pointer selection, arrow/Home/End keyboard inspection, and expandable tables showing values for the selected mode. Phone/tablet navigation uses a drawer; desktop keeps the sidebar. Types live in `routine-admin.ts` on both frontend and backend.

## Security considerations

- Keep `ADMIN_EMAILS` minimal; prefer persisting `role: "admin"` in the database for long-term operators.
- Admin routes inherit global rate limits but are not anonymous—session required.
- CSV import endpoints require both `requireAdmin` and the `x-clearup-client: 1` mutation header; CSV uploads can change catalog data.

## Local admin setup

1. Set `ADMIN_EMAILS=your@email.com` in `backend/.env`.
2. Register/sign in with that email and verify it.
3. Visit `/admin/dashboard` — middleware should treat you as admin.

## Related files

| Area | Path |
|------|------|
| Admin server fetch | `frontend/src/lib/admin-server.ts` |
| Stats types | `frontend/src/types/routine-admin.ts` |
| Routine admin service methods | `backend/src/services/RoutineService.ts` |
| User admin route | `backend/src/routes/userRoutes.ts` |

## Catalog review queue

Custom products enter this queue only after a successful routine save. Entries remain independent snapshots: queue actions never update routine items or create/link catalog products. The queue groups submissions by brand and name after trimming, collapsing whitespace, and ignoring case. Different names and variants remain separate. Grouping happens before pagination; counts describe unique products rather than individual requests.

The page defaults to Pending and also exposes Researching, Needs research, Completed, and Dismissed. Remaining work counts the first three statuses. Completion is manual after importing the researched product; scraper runs and imports do not automatically resolve submissions. Dismissal is reversible and retains every submission. New duplicate submissions inherit the existing group status. Legacy mixed-status groups prefer completed, dismissed, needs_research, researching, then pending; a group status action updates all members together.

Selections apply to the current page (50 groups). Download CSV exports one row per selected group as exactly `submission_tracking_id,brand,name`, using the oldest submission's immutable tracking ID. Downloading does not change a status or imply a completed import. Dismissed groups cannot be exported until returned to an active state. Each group's expanded details retain all member tracking IDs, so external research can refer to the exported representative without losing duplicate submissions. Datascraper's manual CSV handoff remains unchanged; there is no automatic return/import matching yet.

Reads accept limit 1–100 and bounded offset, and return grouped rows plus counts for all five statuses. Mutations accept 1–100 positive integer IDs identifying selected groups, require an admin cookie and mutation header, and use the existing routine mutation rate limit. Group actions resolve all normalized matches, including members outside the selected page. CSV cells are quoted and spreadsheet formula prefixes neutralized. The export is a research list for the scraper, not a catalog import file.

Each submission keeps its integer primary key for admin actions and an immutable, unique UUIDv7 `trackingId` for external tracking. It is generated once by the backend, never regenerated on export or status changes. Migration 019 backfills missing tracking IDs; migration 020 maps legacy Exported entries to Researching. Migration 020 rollback refuses to discard Completed or Needs research decisions. The numbered migration is registered automatically by the migrator's filename glob.

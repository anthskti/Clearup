# PRD: Clearup — Catalog Integrity, UX Polish & Organic Growth Wedge

## 0. Context & Agent Instructions

**Product:** Clearup (`clearup.skin`) — a skincare routine builder, price comparison, and cost calculator platform.
**Goal:** Improve catalog trust, fix surface-level UX friction, and ship a shareable export feature to drive organic acquisition from Reddit, TikTok, and Instagram.

**How to use this document:**

1. Audit the current codebase (frontend pages, backend schemas, CSV import pipeline, and scrapers) against the requirements below.
2. Strictly separate **Page/Frontend Concerns** from **Data/Pipeline Concerns** in your implementation plan.
3. Propose a prioritized execution plan (Quick Wins -> Core Features -> Data Refactors). Do not implement **Backlog** items yet, though you may note schema considerations if relevant.

---

## 1. Page & Frontend Concerns (UI, Copy, Growth)

### 1.1 Copy & Credibility Fixes [Priority: P0 — Quick Win]

- **Problem:** Minor typos and stale catalog stats on the landing page hurt first-impression credibility.
- **Requirements:**
  - Update stale product count copy (currently reads `"Filter over 200+ products"`) to either reflect the current catalog size (`350+` / dynamic count from DB).
  - Fix grammatical typos on the landing page:
    - `"Add each products"` -> `"Add each product"`
    - `"Discover whats right"` -> `"Discover what's right"`
  - Audit landing, routine builder, and about pages for any other copy inconsistencies.

### 1.2 Shareable Routine Card (Image Export) & Reddit Markdown [Priority: P1 — Growth Wedge]

- **Problem:** External links are frequently removed by Reddit moderators and are non-clickable on TikTok/Instagram. Users currently photoshop products together manually to share routines.
- **Requirements:**
  - **PNG Routine Card Export:** Generate a clean, downloadable image of a user's routine containing:
    - Routine title & optional skin-type tags.
    - AM / PM step split with product thumbnails and names.
    - Total estimated routine cost.
    - Subtle `clearup.skin` watermark/footer for organic attribution.
  - **Copy as Reddit Markdown:** One-click button that copies a formatted Markdown table of the routine (Step, Product, Brand, Price) with a clean footer link, modeled after PCPartPicker's Reddit export.
  - **Constraints:** Must work without requiring the user to create an account.

### 1.3 Multi-Region Currency Display (US / CA) [Priority: P1]

- **Problem:** US traffic currently sees `Price (CAD)` and `CA $` across the UI, causing immediate bounce from non-Canadian users.
- **Requirements:**
  - Add a region/currency selector (USD / CAD) in the navigation or routine builder header.
  - Ensure price labels, totals, and merchant links dynamically reflect the selected market (dependent on Data Concern 2.3).
  - Handle missing regional prices gracefully (e.g., clear fallback indicator rather than showing CAD labeled as USD).

### 1.4 Product Analytics & Event Tracking [Priority: P2]

- **Problem:** No visibility into WAU, Day 30 retention, or conversion funnel.
- **Requirements:**
  - Integrate lightweight analytics (e.g., PostHog or Plausible).
  - Track core events: `routine_created`, `product_added`, `routine_exported_png`, `routine_copied_markdown`, `merchant_link_clicked`.

---

## 2. Data & Pipeline Concerns (Catalog, Ingestion, Schema)

### 2.1 Brand Normalization & Deduplication [Priority: P0]

- **Problem:** Inconsistent brand casing/spacing creates duplicate brands and duplicate product listings side-by-side (e.g., `ROUND LAB` vs. `RoundLab`, resulting in duplicate _1025 Dokdo_ lines).
- **Requirements:**
  - Implement a brand normalization layer during ingestion/CSV import (trim, lowercase/canonical slug matching, alias mapping table).
  - Write a one-time audit/migration script to detect and merge existing duplicate brand records and deduplicate their associated product rows without breaking existing user routines.

### 2.2 Category Classification Audit & Guardrails [Priority: P0]

- **Problem:** High-profile products are assigned to incorrect categories (e.g., _Paula's Choice 0.3% Retinol + 2% Bakuchiol Treatment_ and _Drunk Elephant A-Passioni Retinol Cream_ appearing under `eyecare`).
- **Requirements:**
  - Audit existing category assignments (especially `eyecare` vs. `treatment`/`serum`/`moisturizer`).
  - Add validation rules or keyword guardrails to the ingestion/LLM-enrichment pipeline so full-face treatments are not misrouted to `eyecare` unless explicitly labeled as eye products.
  - Ensure manually corrected categories are protected from being overwritten by future scraper/CSV runs.

### 2.3 US Market Pricing & Affiliate Feed Readiness [Priority: P1]

- **Problem:** The US market feature exists, but product prices remain strictly tied to Canada. Scrapers are also brittle against DOM changes.
- **Requirements:**
  - Verify database schema supports multi-region merchant offers (`currency`, `region`/`country_code`, `affiliate_url`, `last_updated`).
  - Ensure the CSV import and merchant-offer update pipeline can ingest US pricing alongside CAD without overwriting Canadian offers.
  - Prepare ingestion interfaces to accept structured affiliate feed data (Amazon, YesStyle, Sephora) to reduce reliance on raw DOM scraping.

### 2.4 Size Variant Grouping (`Mini`, `Jumbo`, etc.) [Priority: P2 — Spike / Research]

- **Problem:** Catalog browsing is cluttered by separate listings for size variants of the exact same product (e.g., `Mini` and `Jumbo` variants of SKIN1004 items).
- **Constraint:** Reliable automated linking across heterogeneous scraped/imported sources is non-trivial.
- **Requirements:**
  - **Do not over-engineer immediately.** Analyze the current `Product` and `ProductMerchant` schema and propose the lowest-friction approach:
    - _Option A:_ Lightweight parent/child or `variant_group_id` linking with a heuristic matcher (strip size/volume tokens like `Mini`, `Jumbo`, `50ml`, `100ml` to flag candidates in the review UI).
    - _Option B:_ Catalog display filter/collapse rule (hide or nest `Mini`/`Jumbo` variants by default in search/browse).

---

## 3. Deferred / Backlog (Out of Scope for Current Sprint)

### 3.1 Routine Compatibility Warning Banner (PCPartPicker Parity)

- **Concept:** Rule-based conflict alerts inside the routine builder (e.g., warning when Retinol + AHA/BHA exfoliants are stacked in the same PM routine).
- **Status:** **Deferred.** Priority list is currently full. Do not implement now, but keep active-ingredient tagging extensibility in mind during any schema updates.

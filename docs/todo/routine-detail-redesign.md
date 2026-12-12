# Routine detail layout redesign

Plan — December 12, 2026. Scope: `/routine/[id]`, not the `/routines` community listing. Suggested PR: `feat: improve routine detail layout`.

**Scope correction after review:** the product grid intentionally matches the builder and must stay unchanged, as must the notes layout. The implementation is limited to mobile description visibility and top-section composition: full-width title/author, a labelled readable description, and a separate pricing/share summary. This correction supersedes the category-card and notes redesign steps below.

This is the next task, before sharing. Afterward: prototype image sizing/rendering → image export with accompanying link → Reddit Markdown → Copy to builder → pilot. The earlier Markdown-first plan remains a formatter reference, not the current delivery order.

## Direction

Preserve category-grouped products and keep AM/PM assignments in the notes section only. Make the page easier to scan through hierarchy, typography, proximity, and consistent surfaces, applying the apple-design skill without changing Clearup's brand or global navigation. No uploads, social posts, profiles, new export actions, dependencies, backend changes, API changes, migrations, or pricing-rule changes.

DevTools baseline: inspected local `/routine/5` at 1440×1000 and 390×844, with catalog/custom products and AM/PM notes. Desktop gives the summary/share box up to 480px, squeezes long titles, and represents sellers with logos alone. Mobile repeats category subtotals and item prices. Description edit controls occupy the intro even when it is empty. Code confirms descriptions render as plain text; the inspected routine has no description, so long-description readability still needs a prototype fixture. Existing notes already follow the desired AM/PM structure.

## Proposed layout

```text
Back to routines
Routine title                         Copy link · owner actions
By author · product count · skin type tags

About this routine                    Price summary
Readable description                  CAD estimate + price coverage
Edit description (owner only)         User-entered/excluded-price explanation

Products
Category heading · item count
[thumbnail] Brand                     CAD price
            Product name              Merchant name · Buy
            Custom label if applicable
... additional products in that category

Routine notes                                      Edit notes
Morning notes                         Night notes
```

On phones, stack title/actions → description → compact price summary → category cards → notes. Morning and Night stack vertically. Keep descriptions fully readable initially; do not add truncation or a second navigation system without evidence from long-content testing.

## Ordered implementation plan

1. **Prototype the composition first.** In `frontend/src/app/(main)/routine/[id]/page.tsx`, build a working layout using existing components and real local routine data. Use temporary in-browser content overrides or local fixtures for long descriptions/names and 4/8/20 products; do not create or edit database routines for visual testing. Inspect desktop, tablet, and narrow phone widths in DevTools before polishing. The later image-card prototype is separate and does not constrain this page.
2. **Reorganize the header and introduction.** Keep title and author together, move skin tags beside identity, and put the existing copy-link control and owner menu in a clear action area outside the pricing card. Add a Back to routines link. Give the description its own labelled section and comfortable reading width (roughly 60–70 characters), body line-height around 1.6, paragraph spacing, preserved line breaks, and wrapping for long tokens. Hide an empty description section from viewers; give owners a compact Add description action. Continue treating content as plain text. Touch `RoutineDetailsEditor.tsx` only for control placement/labels and dialog consistency; leave save behavior intact.
3. **Make the summary compact and explicit.** Keep current regional pricing calculations. Display the currency, complete/partial estimate, and priced-product coverage together. Keep the custom-price and foreign-currency exclusion explanation beside the summary rather than floating above products. With no known prices, show Price unavailable. Avoid a large empty summary card; place it alongside the description on desktop and below it on mobile. The title gets the full content width rather than sharing a fixed-width grid with the summary.
4. **Use consistent category cards.** Replace the wide desktop Category/Seller/Price table with category panels containing aligned product rows. On desktop, use thumbnail + brand/name on the left and price + named seller + purchase action on the right. Stack purchase information naturally under identity on phones. Remove repeated category subtotals; category headers show the label and count. Use consistent 64px thumbnail containers, Clearup placeholders, restrained borders/shadows, and dividers between items. Keep long product names visible. Preserve custom labels, explicit currency, user-entered prices, foreign-currency exclusions, product links, and existing merchant destinations. No seller or Buy action for custom products. Extract a page-specific `RoutineProductRow.tsx` only if it makes the existing catalog/custom branches easier to maintain; do not build a generic card framework.
5. **Polish notes in place.** Update `RoutineUsageSection.tsx` and `RoutineProductNotesView.tsx` so section headings, spacing, text contrast, and surfaces match the products. Keep all assignments/order, blank-note assigned steps, existing edit/save flow, and owner/admin permissions. Avoid modifying shared `RoutineNoteItemHeader.tsx` unless needed; it also affects builder presentation. Empty notes need a quiet, useful state. Description and AM/PM notes remain distinct.
6. **Validate and document.** Update the viewing section of `docs/features/routine-builder-and-guides.md` after implementation. Compare before/after screenshots and inspect interactions in DevTools. Run both packages' tests/builds and frontend lint from their respective directories. Do not add tests that only assert CSS classes; add focused behavior tests only if implementation changes content handling or interaction logic.

## Interaction and accessibility

Use the existing font and Clearup blue, with hierarchy from weight, size, and spacing. Keep body text readable, visible keyboard focus, semantic section headings, and at least 44px action targets. Allow content to grow with text size. Use immediate pressed feedback and restrained color/opacity transitions; respect reduced motion. Decorative glass, new gestures, and entrance animations do not serve this reading task. Keep the existing deletion confirmation and clipboard fallback working.

## Verification and risks

- Inspect at 360/390px, 768px, and 1280/1440px; check 200% zoom, keyboard order, and no horizontal overflow. DevTools emulation is not physical-phone verification.
- Check viewer and owner/admin states, empty/short/multiline/long description, missing tags, no notes, one-period notes, and long note content. Existing local data covers mixed products but not all these states.
- Check 4/8/20 products, several products in one category, long brand/name, same-name custom items, missing/broken images, zero/unknown prices, mixed currencies, and partial totals. Confirm no items disappear during layout changes.
- Check catalog navigation, named merchant links, copy-link feedback/fallback, description edit/cancel/save, note edit/cancel/save, and deletion confirmation without deleting a routine.
- Existing documentation mentions historical JSON descriptions, while the active page/editor uses plain text. If a real fixture exposes raw legacy JSON, identify its format and scope a focused compatibility decision before changing persistence; do not reinterpret arbitrary JSON or rewrite stored content as part of styling.
- Keep Server Components and current data fetching. No new auth flow or client-side loading waterfall. Shared component changes risk builder regressions, so prefer page-local styling and verify any shared callers touched.

Done when identity, description, pricing, product selection, and notes each have a clear place on phone and desktop, with existing functionality retained. This plan does not implement the redesign.

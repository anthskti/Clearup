# Public product URLs

Future work after PostHog and the next catalog data milestone. Give Clearup products readable, stable links and remove the easy sequential lookup path.

1. Add a random, unique `publicId` through a numbered migration. Backfill existing products and generate IDs for new inserts. Keep the numeric primary key for routine references, saved products, merchant offers, imports, and analytics joins. A brand or product rename must preserve the public ID.
2. Add a public-ID lookup in `ProductRepository`, `ProductService`, `productController`, and `productRoutes`. Decide which clients need the public ID in their responses. Audit public detail and merchant endpoints, including batch requests and exposed numeric IDs, so changing the page URL actually closes the sequential lookup path.
3. Add `/product/[slug]` with URLs like `/product/brand-product-name-<publicId>`. Resolve the suffix and use the readable prefix for the canonical URL. Centralize link generation and update catalog cards, builder links, and routine links.
4. Update `frontend/src/lib/analytics.ts` to normalize the new route to `/product/:id`. Keep the existing numeric `product_id` on PostHog events so historical data still joins to the catalog.

Decide how to handle old links before cutover. A public numeric redirect preserves old links and also preserves a way to walk the catalog by ID. Random IDs limit guessing. Public catalog pages and APIs can still be crawled.

Verify backfill uniqueness, stable links after renames, existing routine references, malformed IDs, the legacy route decision, and sanitized PostHog payloads. Run both packages' tests and builds plus frontend lint.

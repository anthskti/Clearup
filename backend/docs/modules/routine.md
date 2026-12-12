# Routine Module (Backend)

The **routine** module is the core idea around Clearup, as it supports developing skincare routine. It aggregates multiple products to create a routine that show final price and user comments.

## Data Models

Routine uses a relational PostgreSQL schema and constructed by two primary models:

- Routines (`Routine.ts`): Holds standard information about a persons routine.
- Routine's Product (`RoutineProduct.ts`): One row per catalog product or custom item, with `category`, optional `amNote` / `pmNote`, and optional `amStepOrder` / `pmStepOrder`. Catalog rows have a `productId`; custom rows have a null `productId` and their own brand/name and optional user-entered price/currency.
- Catalog submission (`CatalogSubmission.ts`): Independent review snapshot created for each custom item on successful bulk routine creation. Notes updates do not create submissions. The snapshot is retained if its source routine item is removed. Each submission has its own integer primary key and a unique UUIDv7 `trackingId`, generated once and carried in CSV exports for external research.

## Repositories

The **repository layer** handles database transactions directly, allowing seperation of logic along with security (from sql injection).

- Routine Repository (`RoutineRepository.ts`): Executes CRUD operations for routines. It also includes pagination for some of the get routines. Additionally, there are admin related queries, for statistics on day guides are created, top authors,, and featured routines.
- Routine Product Repository (`RoutineProductRepository.ts`): Handles database operations specific to product CRUD commands for specific routine.

## Type Definitions

Enforce strict type safety and prevent repetitive inline object declarations, this file contains the core interfaces and Data Transfer Objects (DTOs) used across the module. This helps negate code smells (like repeated code in the repository or service).

- Routine Types (`routines.ts`): Defines the base entity for routine, base entity for routineproduct, and types utilized for object creation and object updates.
- Routine Admin Types (`routine-admin.ts`): Defines admin statistics data transfer objects for the admin dashboard.

## Routine Services (`RoutineService.ts`)

The service layer contains the core business logic, acting as the bridge between the controllers and the database repositories.

- Standard Operations: Organize product and merchant CRUD actions, alongside paginated search logic.
- Admin Operations: Includes a dedicated methods for Admin Stats and Featured Routines for landing page.
- Might need to redesign the CRUD Commands for "adding product to a routine" since instead, I have a BULK method to push. Need a proper way to UPDATE, i don't really understand what the pipeline will be. There is an alternative of just creating a new one.

## Routine Controller (`RoutineController.ts`)

The HTTP communication layer. The controller is responsible for receiving client requests, validating inputs, passing data to the RoutineService, and formatting the final HTTP responses. It contains no important business logic, validating that the internal data structures are not leaked to the client.

## Routine Routes (`routineRoutes.ts`)

Routine routes hold all the server/backend endpoints to Routine.
There are all the Admin Endpoints that requireAdmin to get to them, and the rest of the endpoints are standard CRUD endpoints available to any auth.

**Notes:** Owners save usage notes via `PATCH /api/routines/id/:id/notes` (batch, atomic). Builder create still uses `POST /api/routines/bulk`.

**Security:** State-changing requests require the `x-clearup-client: 1` header and are subject to replace guards on bulk product updates. See [routine-security-fixes.md](../routine-security-fixes.md).

## Custom items in bulk creation

After migration 019, authenticated `POST /api/routines/bulk` accepts mixed catalog/custom items. Each item contains either `productId` or `customBrand` and `customName`, plus category and optional AM/PM fields:

```json
{
  "name": "Evening routine",
  "items": [
    { "productId": 7, "category": "serum" },
    {
      "customBrand": "Skin 1004",
      "customName": "Cooling Balm",
      "category": "moisturizer",
      "customPrice": 19.95,
      "customCurrency": "CAD",
      "pmNote": "Use sparingly"
    }
  ]
}
```

Brand/name are trimmed, required, and limited to 255 characters. The optional whole-product price must be a JSON number from 0 to 99,999,999.99 with at most two decimal places. A price requires currency `CAD` or `USD`; currency without a price is rejected. Prices are stored as `DECIMAL(10,2)` and returned as JSON numbers. A zero price is valid. Custom links are rejected, and custom items never create merchant offers. Review submissions contain only the product identity/category and review metadata, without links or user-entered prices.

All items count toward the existing 20-item limit. Repeated catalog IDs merge as before; custom items are not merged by name. Catalog categories come from the catalog; custom categories retain the user's choice. Validation runs before creating a routine. Routine, item, and submission inserts share one transaction, so any write failure rolls back the save.

Custom items can currently be created only through bulk creation. The legacy single-product add and replacement endpoints reject incoming custom items, and replacement refuses routines already containing them. Saved routines display custom items and support their notes. The notes PATCH accepts exactly one `routineProductId` (any saved item) or legacy `productId` (catalog item) per update; ownership and routine membership are checked, and the entire batch is atomic. Builder controls support custom additions/edits, local notes, and saving.

The builder includes matching-currency custom prices in an estimated total labelled as including user-entered prices. Other currencies remain visible separately without conversion and keep the displayed total partial. Saved-routine details, previews, and regional backend summaries also include matching-currency custom prices. Price filters continue to require complete totals.

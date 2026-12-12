import { currencyForRegion, DEFAULT_REGION, type Region } from "../lib/region";
// Translates storage format to application format

import RoutineModel from "../models/Routine";
import ProductModel from "../models/Product";
import RoutineProductModel from "../models/RoutineProduct";
import FeaturedRoutineModel from "../models/FeaturedRoutine";
import UserModel from "../models/User";
import {
  Routine,
  RoutineWithProducts,
  RoutineProductWithDetails,
  GuideRoutineView,
  GuideRoutinePage,
  CreateRoutineProductInput,
} from "../types/routine";
import {
  FeaturedRoutineEntryRow,
  RoutineDailyCountRow,
  TopAuthorCountRow,
} from "../types/routine-admin";
import PAGINATION from "../config/pagination";
import { Op, QueryTypes, fn, col, literal, type Transaction } from "sequelize";
import { sanitizeSkinTypeTags } from "../types/routineSkinTypeTags";
import { normalizeImageUrls } from "../lib/csvProductImport";
import type { SkinType } from "../types/product";
import sequelize from "../db";
import { RoutineProductRepository } from "./RoutineProductRepository";
import { CatalogSubmissionRepository } from "./CatalogSubmissionRepository";

interface RegionalRoutineTotals {
  total: number;
  pricedProducts: number;
  totalProducts: number;
}

// Reduce offers to one price per product before joining routine items, so multiple
// retailers never multiply a product's contribution to the routine total.
const REGIONAL_ROUTINE_TOTALS_CTE = `
  WITH regional_product_prices AS (
    SELECT "productId", MIN(price) AS price
    FROM product_merchants
    WHERE region = :region
      AND price IS NOT NULL
    GROUP BY "productId"
  ),
  regional_item_prices AS (
    SELECT rp.*, CASE WHEN rp."productId" IS NULL
      THEN CASE WHEN rp."customCurrency" = :currency THEN rp."customPrice" END
      ELSE prices.price END AS "displayPrice"
    FROM routine_products rp
    LEFT JOIN regional_product_prices prices ON prices."productId" = rp."productId"
  ),
  regional_routine_totals AS (
    SELECT
      rp."routineId",
      COALESCE(SUM(rp."displayPrice"), 0)::float AS total,
      COUNT(rp."displayPrice")::int AS "pricedProducts",
      COUNT(*)::int AS "totalProducts"
    FROM regional_item_prices rp
    GROUP BY rp."routineId"
  )
`;

export class RoutineRepository {
  async countAll(): Promise<number> {
    return RoutineModel.count();
  }

  async countRoutineProductLinks(): Promise<number> {
    return RoutineProductModel.count();
  }

  // Get all routines
  async findAll(
    limit: number = PAGINATION.LIMIT,
    offset: number = PAGINATION.OFFSET,
  ): Promise<Routine[]> {
    const routines = await RoutineModel.findAll({
      limit: limit,
      offset: offset,
      order: [["createdAt", "DESC"]],
      include: [this.authorInclude()],
    });
    return routines.map((routine: any) => this.mapToRoutineType(routine));
  }

  // GET routines by userId
  async findByUserId(userId: string): Promise<Routine[]> {
    const routines = await RoutineModel.findAll({
      where: { userId },
      include: [this.authorInclude()],
    });
    return routines.map((routine: any) => this.mapToRoutineType(routine));
  }

  //Get routines for a user with linked products (regional prices load separately).
  async findByUserIdWithProducts(userId: string): Promise<RoutineWithProducts[]> {
    const routines = await RoutineModel.findAll({
      where: { userId },
      include: [
        this.authorInclude(),
        {
          model: RoutineProductModel,
          as: "routineProducts",
          separate: true,
          order: [
            ["category", "ASC"],
            ["productId", "ASC"], // Stable sort (same products per routine).
            ["id", "ASC"],
          ],
          include: [
            {
              model: ProductModel,
              as: "product",
              attributes: [
                "id",
                "name",
                "brand",
                "category",
                "imageUrls",
              ],
            },
          ],
        },
      ],
    });
    return routines.map((routine: any) =>
      this.mapToRoutineWithProductsType(routine),
    );
  }

  // GET routine (singular) by Id
  async findById(id: string): Promise<Routine | null> {
    const routine = await RoutineModel.findByPk(parseInt(id), {
      include: [this.authorInclude()],
    });
    return routine ? this.mapToRoutineType(routine) : null;
  }

  // GET routine (singular) by Id, outputting the routine's products
  async findByIdWithProducts(id: string): Promise<RoutineWithProducts | null> {
    const routine = await RoutineModel.findByPk(parseInt(id), {
      include: [
        this.authorInclude(),
        {
          model: RoutineProductModel,
          as: "routineProducts",
          separate: true,
          order: [
            ["category", "ASC"],
            ["productId", "ASC"], // Same here, more stable
            ["id", "ASC"],
          ],
          include: [
            {
              model: ProductModel, // Import your ProductModel
              as: "product", // Must match the alias in associations.ts
              attributes: [
                "id",
                "name",
                "brand",
                "category",
                "price",
                "imageUrls",
              ],
            },
          ],
        },
      ],
    });
    return routine ? this.mapToRoutineWithProductsType(routine) : null;
  }

  // GET recent guides with date and count
  async getDailyRoutineCounts(start: Date, endExclusive: Date): Promise<RoutineDailyCountRow[]> {
    return RoutineModel.findAll({
      where: {
        createdAt: {
          [Op.gte]: start,
          [Op.lt]: endExclusive,
        },
      } as any,
      attributes: [
        [literal(`TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD')`), "day"],
        [literal("COUNT(*)"), "count"],
      ],
      group: ["day"],
      raw: true,
    }) as unknown as RoutineDailyCountRow[];
  }

  // GET top authors with count
  async getTopAuthors(limit = 5): Promise<TopAuthorCountRow[]> {
    return RoutineModel.findAll({
      attributes: ["userId", [fn("COUNT", col("*")), "count"]],
      group: ["userId"],
      order: [[literal("count"), "DESC"]],
      limit,
      raw: true,
    }) as unknown as TopAuthorCountRow[];
  }

  // GET featured count
  async getFeaturedCount(): Promise<number> {
    return FeaturedRoutineModel.count({ where: { isActive: true } });
  }

  // GET featured routines entries (limit 20)
  async getFeaturedEntries(limit = 20): Promise<FeaturedRoutineEntryRow[]> {
    return FeaturedRoutineModel.findAll({
      where: { isActive: true },
      order: [["position", "ASC"], ["createdAt", "DESC"], ["id", "ASC"]],
      limit,
      raw: true,
    }) as unknown as FeaturedRoutineEntryRow[];
  }

  // GET featured routine by routineId
  async findFeaturedByRoutineId(routineId: number): Promise<any | null> {
    return FeaturedRoutineModel.findOne({ where: { routineId, isActive: true } });
  }

  // POST create a featured routine
  async createFeaturedRoutine(routineId: number, pinnedBy: string): Promise<void> {
    await sequelize.transaction(async (transaction) => {
      await this.lockFeaturedOrder(transaction);
      const active = await FeaturedRoutineModel.findAll({
        where: { isActive: true },
        order: [["position", "ASC"], ["id", "ASC"]],
        transaction,
      });
      if (active.some((entry) => entry.routineId === routineId)) return;
      if (active.length >= 20) throw new Error("Featured guide limit reached (20)");
      const existing = await FeaturedRoutineModel.findOne({
        where: { routineId },
        transaction,
      });
      if (existing) {
        await existing.update({ isActive: true, position: active.length, pinnedBy }, { transaction });
      } else {
        await FeaturedRoutineModel.create({ routineId, pinnedBy, position: active.length, isActive: true }, { transaction });
      }
    });
  }

  // DELETE featured routine by routineId
  async removeFeaturedRoutine(routineId: number): Promise<boolean> {
    return sequelize.transaction(async (transaction) => {
      await this.lockFeaturedOrder(transaction);
      const active = await FeaturedRoutineModel.findAll({
        where: { isActive: true },
        order: [["position", "ASC"], ["id", "ASC"]],
        transaction,
      });
      const removed = active.find((entry) => entry.routineId === routineId);
      if (!removed) return false;
      await removed.update({ isActive: false }, { transaction });
      for (const [position, entry] of active.filter((item) => item !== removed).entries()) {
        if (entry.position !== position) await entry.update({ position }, { transaction });
      }
      return true;
    });
  }

  async saveFeaturedRoutineOrder(routineIds: number[], pinnedBy: string): Promise<void> {
    await sequelize.transaction(async (transaction) => {
      await this.lockFeaturedOrder(transaction);
      const existingRoutines = routineIds.length
        ? await RoutineModel.count({ where: { id: routineIds }, transaction })
        : 0;
      if (existingRoutines !== routineIds.length) throw new Error("One or more routines were not found");

      const previous = routineIds.length
        ? await FeaturedRoutineModel.findAll({ where: { routineId: routineIds }, transaction })
        : [];
      const previousByRoutine = new Map(previous.map((entry) => [entry.routineId, entry]));
      await FeaturedRoutineModel.update({ isActive: false }, {
        where: { isActive: true },
        transaction,
      });

      for (const [position, routineId] of routineIds.entries()) {
        const entry = previousByRoutine.get(routineId);
        if (entry) {
          // Bulk deactivation leaves loaded instances stale; explicitly write the active state.
          await FeaturedRoutineModel.update({
            isActive: true,
            position,
            ...(!entry.isActive && pinnedBy ? { pinnedBy } : {}),
          }, { where: { id: entry.id }, transaction });
        } else {
          await FeaturedRoutineModel.create({ routineId, pinnedBy, position, isActive: true }, { transaction });
        }
      }
    });
  }

  private async lockFeaturedOrder(transaction: Transaction): Promise<void> {
    // Serialize competing admin saves and legacy add/remove calls.
    await sequelize.query("SELECT pg_advisory_xact_lock(74218031)", { transaction });
  }

  // GET routines by ids
  async findManyByIds(ids: number[]): Promise<Routine[]> {
    if (!ids.length) {
      return [];
    }
    const routines = await RoutineModel.findAll({
      where: { id: ids },
      include: [this.authorInclude()],
    });
    return routines.map((routine: any) => this.mapToRoutineType(routine));
  }

  /**
   * Batched: first up to `limitPerRoutine` distinct product image URLs per routine,
   * in routine-product row order (stable, cheap for featured cards).
   */
  async findPreviewImageUrlsForRoutines(
    routineIds: number[],
    limitPerRoutine: number,
  ): Promise<Map<number, string[]>> {
    const map = new Map<number, string[]>();
    if (!routineIds.length || limitPerRoutine <= 0) {
      return map;
    }
    for (const id of routineIds) {
      map.set(id, []);
    }

    const rows = await RoutineProductModel.findAll({
      where: { routineId: routineIds },
      include: [
        {
          model: ProductModel,
          as: "product",
          attributes: ["imageUrls"],
          required: false,
        },
      ],
      order: [
        ["routineId", "ASC"],
        ["id", "ASC"],
      ],
    });

    for (const row of rows) {
      const rid = row.routineId;
      const bucket = map.get(rid);
      if (!bucket || bucket.length >= limitPerRoutine) {
        continue;
      }
      if (row.productId === null) {
        bucket.push("/assets/clearupbottle.webp");
        continue;
      }
      const urls = normalizeImageUrls(
        (row as { product?: { imageUrls?: unknown } }).product?.imageUrls,
      );
      if (urls.length === 0) {
        continue;
      }
      const firstUrl = urls[0];
      if (typeof firstUrl !== "string" || !firstUrl.trim()) {
        continue;
      }
      if (!bucket.includes(firstUrl)) {
        bucket.push(firstUrl);
      }
    }
    return map;
  }

  async findRegionalRoutineTotals(
    routineIds: number[],
    region: Region,
  ): Promise<Map<number, RegionalRoutineTotals>> {
    const totals = new Map<number, RegionalRoutineTotals>();
    if (!routineIds.length) return totals;

    const rows = await sequelize.query<RegionalRoutineTotals & { routineId: number }>(
      `${REGIONAL_ROUTINE_TOTALS_CTE}
      SELECT "routineId", total, "pricedProducts", "totalProducts"
      FROM regional_routine_totals
      WHERE "routineId" IN (:routineIds)`,
      {
        replacements: { routineIds, region, currency: currencyForRegion(region) },
        type: QueryTypes.SELECT,
      },
    );
    for (const row of rows) {
      totals.set(Number(row.routineId), {
        total: Number(row.total) || 0,
        pricedProducts: Number(row.pricedProducts) || 0,
        totalProducts: Number(row.totalProducts) || 0,
      });
    }
    return totals;
  }

  // Public guides: only routines whose owner exists in `user` (registered accounts).
  // Stable newest-first order with optional tag and total-price filters.
  async findGuidesPublic(options: {
    limit: number;
    offset: number;
    tags: SkinType[];
    minPrice?: number;
    maxPrice?: number;
    region?: Region;
  }): Promise<GuideRoutinePage> {
    const { limit, offset, tags, minPrice, maxPrice } = options;
    const region = options.region ?? DEFAULT_REGION;

    const tagsClause =
      tags.length > 0
        ? `AND r."skinTypeTags" && ARRAY[${tags
            .map((t) => sequelize.escape(t))
            .join(",")}]::varchar[]`
        : "";

    const hasMinPrice = minPrice !== undefined && Number.isFinite(minPrice) && minPrice > 0;
    const hasMaxPrice = maxPrice !== undefined && Number.isFinite(maxPrice) && maxPrice >= 0;

    // Price filters require a complete total. Empty routines retain their zero total.
    const completeRoutineClause = hasMinPrice || hasMaxPrice
      ? 'AND COALESCE(totals."pricedProducts", 0) = COALESCE(totals."totalProducts", 0)'
      : "";
    const minPriceClause = hasMinPrice ? "AND COALESCE(totals.total, 0) >= :minPrice" : "";
    const maxPriceClause = hasMaxPrice ? "AND COALESCE(totals.total, 0) <= :maxPrice" : "";

    const filterReplacements = {
      region,
      currency: currencyForRegion(region),
      ...(hasMinPrice ? { minPrice } : {}),
      ...(hasMaxPrice ? { maxPrice } : {}),
    };
    const replacements = { ...filterReplacements, limit, offset };

    // Count and page queries share exactly the same pricing and eligibility rules.
    const eligibleRoutinesSql = `
      FROM routines r
      INNER JOIN "user" u ON u.id = r."userId"
      LEFT JOIN regional_routine_totals totals ON totals."routineId" = r.id
      WHERE 1 = 1
      ${tagsClause}
      ${completeRoutineClause}
      ${minPriceClause}
      ${maxPriceClause}
    `;

    const countRows = await sequelize.query<{ total: number | string }>(
      `${REGIONAL_ROUTINE_TOTALS_CTE}
      SELECT COUNT(*) AS total
      ${eligibleRoutinesSql}`,
      { replacements: filterReplacements, type: QueryTypes.SELECT },
    );
    const total = Number(countRows[0]?.total) || 0;

    const idRows = await sequelize.query<{ id: number }>(
      `${REGIONAL_ROUTINE_TOTALS_CTE}
      SELECT r.id
      ${eligibleRoutinesSql}
      ORDER BY r."createdAt" DESC, r.id DESC
      LIMIT :limit OFFSET :offset`,
      { replacements, type: QueryTypes.SELECT },
    );

    const orderedIds = idRows.map((row) => row.id);
    if (!orderedIds.length) {
      return { routines: [], total };
    }

    const routines = await this.findManyByIds(orderedIds);
    const orderIndex = new Map(orderedIds.map((id, i) => [id, i]));
    const sorted = [...routines].sort(
      (a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0),
    );

    const [previewMap, priceMap] = await Promise.all([
      this.findPreviewImageUrlsForRoutines(orderedIds, 4),
      this.findRegionalRoutineTotals(orderedIds, region),
    ]);

    const guideRoutines = sorted.map(
      (r): GuideRoutineView => ({
        routineId: r.id,
        name: r.name,
        description: r.description,
        userId: r.userId,
        author: r.author,
        skinTypeTags: r.skinTypeTags ?? [],
        previewImageUrls: previewMap.get(r.id) ?? [],
        estimatedTotalPrice: priceMap.get(r.id)?.total ?? 0,
        pricedProducts: priceMap.get(r.id)?.pricedProducts ?? 0,
        missingPriceCount: (priceMap.get(r.id)?.totalProducts ?? 0) - (priceMap.get(r.id)?.pricedProducts ?? 0),
      }),
    );
    return { routines: guideRoutines, total };
  }

  // POST a single routine
  async create(routineData: {
    name: string;
    description?: string;
    userId: string;
    skinTypeTags?: SkinType[];
  }, transaction?: Transaction): Promise<Routine> {
    const routine = await RoutineModel.create({
      ...routineData,
      skinTypeTags: sanitizeSkinTypeTags(routineData.skinTypeTags ?? []),
    }, { transaction });
    return this.mapToRoutineType(routine);
  }

  async createWithProducts(
    routineData: { name: string; description?: string; userId: string; skinTypeTags?: SkinType[] },
    items: Omit<CreateRoutineProductInput, "routineId">[],
  ): Promise<RoutineWithProducts> {
    const routineProducts = new RoutineProductRepository();
    const submissions = new CatalogSubmissionRepository();
    return sequelize.transaction(async (transaction) => {
      const routine = await this.create(routineData, transaction);
      const products = await routineProducts.createManyForRoutine(routine.id, items, transaction);
      await submissions.createForCustomItems(products, transaction);
      return { ...routine, products };
    });
  }

  // PUT update a single routine by ID
  async update(
    id: number,
    updates: Partial<{
      name: string;
      description?: string;
      skinTypeTags: SkinType[];
    }>,
  ): Promise<Routine | null> {
    const [rows, [updatedRoutine]] = await RoutineModel.update(updates, {
      where: { id },
      returning: true,
    });
    return rows > 0 ? this.mapToRoutineType(updatedRoutine) : null;
  }

  // DELETE routine by ID
  async delete(routineId: number, userId: string): Promise<boolean> {
    const deleted = await RoutineModel.destroy({
      where: { id: routineId, userId: userId },
    });
    return deleted > 0;
  }

  private authorInclude() {
    return {
      model: UserModel,
      as: "user",
      attributes: ["id", "name", "email"],
      required: false,
    };
  }

  private mapAuthor(dbRoutine: any): Routine["author"] {
    const u = dbRoutine.user;
    if (!u) return undefined;
    return {
      id: String(u.id),
      name: String(u.name ?? ""),
      email: String(u.email ?? ""),
    };
  }

  private mapToRoutineType(dbRoutine: any): Routine {
    return {
      id: dbRoutine.id,
      name: dbRoutine.name,
      description: dbRoutine.description,
      userId: dbRoutine.userId,
      skinTypeTags: sanitizeSkinTypeTags(dbRoutine.skinTypeTags),
      author: this.mapAuthor(dbRoutine),
    };
  }

  private mapToRoutineWithProductsType(dbRoutine: any): RoutineWithProducts {
    return {
      id: dbRoutine.id,
      name: dbRoutine.name,
      description: dbRoutine.description,
      userId: dbRoutine.userId,
      skinTypeTags: sanitizeSkinTypeTags(dbRoutine.skinTypeTags),
      author: this.mapAuthor(dbRoutine),
      products: dbRoutine.routineProducts
        ? dbRoutine.routineProducts.map(
            (rp: any): RoutineProductWithDetails => ({
              id: rp.id,
              routineId: rp.routineId,
              productId: rp.productId,
              customBrand: rp.customBrand ?? null,
              customName: rp.customName ?? null,
              customPrice: rp.customPrice == null ? null : Number(rp.customPrice),
              customCurrency: rp.customCurrency ?? null,
              category: rp.category,
              amNote: rp.amNote,
              pmNote: rp.pmNote,
              amStepOrder: rp.amStepOrder,
              pmStepOrder: rp.pmStepOrder,
              product: rp.product
                ? {
                    id: rp.product.id,
                    name: rp.product.name,
                    brand: rp.product.brand,
                    category: rp.product.category,
                    imageUrls: normalizeImageUrls(rp.product.imageUrls),
                  }
                : undefined,
            }),
          )
        : undefined,
    };
  }
}

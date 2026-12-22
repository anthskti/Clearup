import { DEFAULT_REGION, type Region } from "../lib/region";
import { RoutineRepository } from "../repositories/RoutineRepository";
import { RoutineProductRepository } from "../repositories/RoutineProductRepository";
import { ProductRepository } from "../repositories/ProductRepository";
import { UserRepository } from "../repositories/UserRepository";
import {
  Routine,
  RoutineWithProducts,
  RoutineProduct,
  GuideRoutinePage,
  AddRoutineProductInput,
  CreateRoutineWithProductsInput,
  UpdateRoutineProductInput,
  CreateRoutineProductInput,
} from "../types/routine";
import { AdminStats, FeaturedRoutineCandidate, FeaturedRoutineView } from "../types/routine-admin";
import { BasicUserRow, UserDailyCountRow } from "../types/user";
import { SkinType } from "../types/product";
import { sanitizeSkinTypeTags } from "../types/routineSkinTypeTags";
import {
  parseRoutineProductItems,
  RoutineProductValidationError,
} from "../lib/routineProductItems";
import { parseRoutineNoteUpdates } from "../lib/routineProductNotes";
import { RoutineProductReplaceError } from "../lib/routineSecurity";
import PAGINATION from "../config/pagination";

export class RoutineService {
  private routineRepository: RoutineRepository;
  private routineProductRepository: RoutineProductRepository;
  private productRepository: ProductRepository;
  private userRepository: UserRepository;

  constructor() {
    this.routineRepository = new RoutineRepository();
    this.routineProductRepository = new RoutineProductRepository();
    this.productRepository = new ProductRepository();
    this.userRepository = new UserRepository();
  }
  // Standard CRUD Methods

  // GET all routines
  async getAllRoutines(
    limit: number = PAGINATION.LIMIT,
    offset: number = PAGINATION.OFFSET,
  ): Promise<Routine[]> {
    return this.routineRepository.findAll(limit, offset);
  }

  // GET routines by userId (includes products + imageUrls for UI previews)
  async getRoutinesByUserId(userId: string): Promise<RoutineWithProducts[]> {
    return this.routineRepository.findByUserIdWithProducts(userId);
  }

  // GET routine (singular) by Id
  async getRoutineById(id: string): Promise<Routine | null> {
    return this.routineRepository.findById(id);
  }

  // GET routine with its products
  async getRoutineWithProducts(
    id: string,
  ): Promise<RoutineWithProducts | null> {
    return this.routineRepository.findByIdWithProducts(id);
  }

  // GET Admin Statistics
  async getAdminStats(daysInput?: number): Promise<AdminStats> {
    const days = daysInput ?? 30;
    const now = new Date();
    const dayMs = 24 * 60 * 60 * 1000;
    // Exclude today's partial activity and use UTC for both query bounds and buckets.
    const endExclusive = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const since = new Date(endExclusive.getTime() - days * dayMs);
    const previousSince = new Date(since.getTime() - days * dayMs);
    const startDate = since.toISOString().slice(0, 10);
    const previousStartDate = previousSince.toISOString().slice(0, 10);

    const [totalUsers, totalRoutines, totalRoutineProductLinks, featuredCount] =
      await Promise.all([
        this.userRepository.countAll(),
        this.routineRepository.countAll(),
        this.routineRepository.countRoutineProductLinks(),
        this.routineRepository.getFeaturedCount(),
      ]);

    const [recentUsers, recentRoutines, topAuthorsRaw] = await Promise.all([
      this.userRepository.getDailyUserCounts(previousSince, endExclusive),
      this.routineRepository.getDailyRoutineCounts(previousSince, endExclusive),
      this.routineRepository.getTopAuthors(5),
    ]);
    const topAuthorIds = topAuthorsRaw.map((row) => String(row.userId));
    const topUsers = await this.userRepository.findBasicByIds(topAuthorIds);

    const topUserMap = new Map<string, BasicUserRow>(
      topUsers.map((user) => [user.id, user]),
    );
    const topAuthors = topAuthorsRaw.map((row) => {
      const user = topUserMap.get(row.userId);
      return {
        userId: String(row.userId),
        name: user?.name || "Unknown user",
        email: user?.email || "",
        count: Number(row.count) || 0,
      };
    });

    const seriesByDate = new Map<
      string,
      { date: string; users: number; routines: number }
    >();
    for (let i = 0; i < days; i += 1) {
      const date = new Date(since.getTime() + i * dayMs);
      const key = date.toISOString().slice(0, 10);
      seriesByDate.set(key, { date: key, users: 0, routines: 0 });
    }

    let previousUsers = 0;
    let previousRoutines = 0;
    for (const row of recentUsers as UserDailyCountRow[]) {
      const key = row.day;
      const current = seriesByDate.get(key);
      if (current) current.users = Number(row.count) || 0;
      else if (key >= previousStartDate && key < startDate) {
        previousUsers += Number(row.count) || 0;
      }
    }
    for (const row of recentRoutines) {
      const key = row.day;
      const current = seriesByDate.get(key);
      if (current) current.routines = Number(row.count) || 0;
      else if (key >= previousStartDate && key < startDate) {
        previousRoutines += Number(row.count) || 0;
      }
    }

    const series = Array.from(seriesByDate.values());
    return {
      totals: {
        users: totalUsers,
        routines: totalRoutines,
        routineProductLinks: totalRoutineProductLinks,
        featuredRoutines: featuredCount,
      },
      series,
      period: {
        startDate,
        endDate: new Date(endExclusive.getTime() - dayMs).toISOString().slice(0, 10),
        users: series.reduce((sum, row) => sum + row.users, 0),
        routines: series.reduce((sum, row) => sum + row.routines, 0),
        previousUsers,
        previousRoutines,
      },
      topAuthors,
    };
  }

  // GET featured routines
  async getFeaturedRoutines(region: Region = DEFAULT_REGION): Promise<FeaturedRoutineView[]> {
    const featuredEntries = await this.routineRepository.getFeaturedEntries(20); // 20 sets the limit
    const routineIds = featuredEntries.map((entry) => Number(entry.routineId));
    const routines = await this.routineRepository.findManyByIds(routineIds);
    const [previewMap, priceMap] = await Promise.all([
      this.routineRepository.findPreviewImageUrlsForRoutines(routineIds, 4),
      this.routineRepository.findRegionalRoutineTotals(routineIds, region),
    ]);

    const routineMap = new Map(
      routines.map((routine) => [routine.id, routine]),
    );
    return featuredEntries
      .map((entry) => {
        const routine = routineMap.get(entry.routineId);
        if (!routine) return null;
        return {
          routineId: routine.id,
          name: routine.name,
          description: routine.description,
          userId: routine.userId,
          pinnedBy: entry.pinnedBy,
          author: routine.author,
          skinTypeTags: routine.skinTypeTags ?? [],
          previewImageUrls: previewMap.get(routine.id) ?? [],
          estimatedTotalPrice: priceMap.get(routine.id)?.total ?? 0,
          pricedProducts: priceMap.get(routine.id)?.pricedProducts ?? 0,
          missingPriceCount: (priceMap.get(routine.id)?.totalProducts ?? 0) - (priceMap.get(routine.id)?.pricedProducts ?? 0),
        };
      })
      .filter(Boolean) as FeaturedRoutineView[];
  }

  async getFeaturedCandidate(routineId: number, region: Region = DEFAULT_REGION): Promise<FeaturedRoutineCandidate | null> {
    const routine = await this.routineRepository.findById(String(routineId));
    if (!routine) return null;
    const [imageMap, priceMap] = await Promise.all([
      this.routineRepository.findPreviewImageUrlsForRoutines([routineId], 4),
      this.routineRepository.findRegionalRoutineTotals([routineId], region),
    ]);
    return {
      routineId,
      name: routine.name,
      authorLabel: routine.author?.name?.trim() ?? "",
      skinTypeTags: routine.skinTypeTags ?? [],
      previewImageUrls: imageMap.get(routineId) ?? [],
      estimatedTotalPrice: priceMap.get(routineId)?.total ?? 0,
      pricedProducts: priceMap.get(routineId)?.pricedProducts ?? 0,
      missingPriceCount: (priceMap.get(routineId)?.totalProducts ?? 0) - (priceMap.get(routineId)?.pricedProducts ?? 0),
    };
  }

  async saveFeaturedRoutineOrder(routineIds: number[], userId: string): Promise<void> {
    if (routineIds.length > 20 || new Set(routineIds).size !== routineIds.length) {
      throw new Error("Featured routines must be unique and limited to 20");
    }
    await this.routineRepository.saveFeaturedRoutineOrder(routineIds, userId);
  }

  // GET public guides from registered users
  async getPublicGuides(options: {
    limit: number;
    offset: number;
    tags: SkinType[];
    minPrice?: number;
    maxPrice?: number;
    region?: Region;
  }): Promise<GuideRoutinePage> {
    return this.routineRepository.findGuidesPublic(options);
  }

  // POST add a featured routine
  async addFeaturedRoutine(
    routineId: number,
    userId: string,
  ): Promise<{
    status: "created" | "already_featured";
  }> {
    const routine = await this.routineRepository.findById(String(routineId));
    if (!routine) {
      throw new Error("Routine not found");
    }

    const alreadyFeatured =
      await this.routineRepository.findFeaturedByRoutineId(routineId);
    if (alreadyFeatured) {
      return { status: "already_featured" };
    }

    const featuredCount = await this.routineRepository.getFeaturedCount();
    if (featuredCount >= 20) {
      throw new Error("Featured guide limit reached (20)");
    }

    await this.routineRepository.createFeaturedRoutine(routineId, userId);
    return { status: "created" };
  }

  async removeFeaturedRoutine(routineId: number): Promise<boolean> {
    return this.routineRepository.removeFeaturedRoutine(routineId);
  }

  // POST a single routine
  async createRoutine(routineData: {
    name: string;
    description?: string;
    userId: string;
  }): Promise<Routine> {
    return this.routineRepository.create(routineData);
  }

  // PUT update a single routine by ID
  async updateRoutine(
    id: number,
    updates: Partial<{
      name: string;
      description?: string;
      skinTypeTags: unknown;
    }>,
  ): Promise<Routine | null> {
    const payload: Partial<{
      name: string;
      description?: string;
      skinTypeTags: ReturnType<typeof sanitizeSkinTypeTags>;
    }> = {};
    if (updates.name !== undefined) {
      payload.name = updates.name;
    }
    if (updates.description !== undefined) {
      payload.description = updates.description;
    }
    if (updates.skinTypeTags !== undefined) {
      payload.skinTypeTags = sanitizeSkinTypeTags(updates.skinTypeTags);
    }
    if (Object.keys(payload).length === 0) {
      return this.routineRepository.findById(String(id));
    }
    return this.routineRepository.update(id, payload);
  }

  // DELETE routine by ID
  async deleteRoutine(id: number, userId: string): Promise<boolean> {
    return this.routineRepository.delete(id, userId);
  }

  // POST Add a product to a routine
  async addProductToRoutine(
    routineId: number,
    productData: AddRoutineProductInput,
  ): Promise<RoutineProduct> {
    const [item] = parseRoutineProductItems([productData], {
      fieldName: "items",
    });
    if (item.productId === null) {
      throw new RoutineProductValidationError("Save custom products when creating a routine with POST /api/routines/bulk");
    }
    const [withLiveCategory] = await this.applyLiveProductCategories([item]);
    return this.routineProductRepository.create({
      routineId,
      ...withLiveCategory,
    });
  }

  // PUT full replace of routine_products (edit saved routine from builder).
  async upsertRoutineProducts(
    routineId: number,
    products: AddRoutineProductInput[],
    options?: { confirmClear?: boolean },
  ): Promise<void> {
    const existing = await this.routineProductRepository.findByRoutineId(
      routineId,
    );
    if (existing.some((item) => item.productId === null)) {
      throw new RoutineProductReplaceError("Cannot replace products in a routine containing custom items. Use the notes editor to update usage notes.");
    }
    const items = await this.applyLiveProductCategories(
      parseRoutineProductItems(products, { fieldName: "products" }),
    );
    if (items.some((item) => item.productId === null)) {
      throw new RoutineProductValidationError("Save custom products when creating a routine with POST /api/routines/bulk");
    }

    if (items.length === 0 && existing.length > 0 && !options?.confirmClear) {
      throw new RoutineProductReplaceError(
        "Refusing to clear all routine products. Pass confirmClear: true to intentionally remove every product.",
      );
    }

    await this.routineProductRepository.replaceAllForRoutine(
      routineId,
      items,
    );
  }

  // PATCH batch usage notes — only touches note fields on existing junction rows. 
  async saveRoutineNotes(
    routineId: number,
    rawUpdates: unknown,
  ): Promise<RoutineProduct[]> {
    const updates = parseRoutineNoteUpdates(rawUpdates);
    const existing = await this.routineProductRepository.findByRoutineId(
      routineId,
    );
    const targetedRows = new Set<number>();
    for (const update of updates) {
      const row = existing.find((item) => update.routineProductId !== undefined
        ? item.id === update.routineProductId
        : item.productId === update.productId);
      if (!row) throw new RoutineProductValidationError("Product is not in this routine");
      // Reject aliases targeting the same row so update order cannot silently win.
      if (targetedRows.has(row.id)) throw new RoutineProductValidationError("Duplicate routine item target");
      targetedRows.add(row.id);
    }

    const results = await this.routineProductRepository.updateNotesBatch(
      routineId,
      updates,
    );

    if (results.length !== updates.length) {
      throw new RoutineProductValidationError(
        "One or more routine products could not be updated",
      );
    }

    return results;
  }

  // PATCH one product row (notes / step order only, category follows catalog).
  async patchRoutineProduct(
    routineId: number,
    productId: number,
    updates: UpdateRoutineProductInput,
  ): Promise<RoutineProduct | null> {
    return this.routineProductRepository.updateByRoutineAndProduct(
      routineId,
      productId,
      updates,
    );
  }

  // INFO: IDK about this, i was thinking of just overwriting the routine and updating.
  // DELETE a product from a routine
  async removeProductFromRoutine(
    routineProductId: number,
    // userId: number
  ): Promise<boolean> {
    /*
    const item = await this.routineProductRepository.findById(routineProductId.toString());
    const routine = await this.routineRepository.findById(item.routineId.toString());
    if (routine.userId !== userId) throw new Error("Unauthorized");
    */
    return this.routineProductRepository.delete(routineProductId);
  }

  // PUT update a routineProducts info in a routine
  async updateProductInRoutine(
    routineProductId: number,
    updates: UpdateRoutineProductInput,
  ): Promise<RoutineProduct | null> {
    return this.routineProductRepository.update(routineProductId, updates);
  }

  // GET all products in a routine
  async getRoutineProducts(routineId: number): Promise<RoutineProduct[]> {
    return this.routineProductRepository.findByRoutineId(routineId);
  }

  // GET routine's product by Id; not needed.
  async getRoutineProductById(id: string): Promise<RoutineProduct | null> {
    return this.routineProductRepository.findById(id);
  }

  // POST Create routine with products in bulk
  async createRoutineWithProducts(
    data: CreateRoutineWithProductsInput,
  ): Promise<RoutineWithProducts> {
    if (!data.name.trim()) {
      throw new RoutineProductValidationError("Routine name is required");
    }
    const items = await this.applyLiveProductCategories(
      parseRoutineProductItems(data.items, { fieldName: "items" }),
    );
    if (items.length === 0) {
      throw new RoutineProductValidationError(
        "items must include at least one product",
      );
    }
    return this.routineRepository.createWithProducts({
      name: data.name.trim(),
      description: data.description,
      userId: data.userId,
      skinTypeTags: data.skinTypeTags !== undefined ? sanitizeSkinTypeTags(data.skinTypeTags) : undefined,
    }, items);
  }

  // Overwrite client-sent category with live products.category before persisting join rows. 
  private async applyLiveProductCategories(
    items: Omit<CreateRoutineProductInput, "routineId">[],
  ): Promise<Omit<CreateRoutineProductInput, "routineId">[]> {
    if (!items.length) return items;

    const productIds = items.map((item) => item.productId).filter((id): id is number => id !== null);
    const categories = productIds.length ? await this.productRepository.findCategoriesByIds(productIds) : new Map();

    return items.map((item) => {
      if (item.productId === null) return item;
      const live = categories.get(item.productId);
      if (!live) {
        throw new RoutineProductValidationError(
          `Product ${item.productId} was not found`,
        );
      }
      return { ...item, category: live };
    });
  }
}

import type { Transaction } from "sequelize";
import CatalogSubmission from "../models/CatalogSubmission";
import type { RoutineProduct } from "../types/routine";

export class CatalogSubmissionRepository {
  async createForCustomItems(items: RoutineProduct[], transaction: Transaction): Promise<void> {
    const submissions = items.filter((item) => item.productId === null).map((item) => ({
      sourceRoutineProductId: item.id,
      brand: item.customBrand!,
      name: item.customName!,
      category: item.category,
    }));
    if (submissions.length) await CatalogSubmission.bulkCreate(submissions, { transaction });
  }
}

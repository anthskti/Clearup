import sequelize from "../db";
import { Op, type Transaction } from "sequelize";
import RoutineProductModel from "../models/RoutineProduct";
import type { RoutineNoteUpdateInput } from "../lib/routineProductNotes";
import { toNoteOnlyPatch } from "../lib/routineProductNotes";
import { RoutineProductValidationError } from "../lib/routineProductParse";
import type { ProductCategory } from "../types/product";
import {
  CreateRoutineProductInput,
  RoutineProduct,
  UpdateRoutineProductInput,
} from "../types/routine";
import { withFencedImportWrite } from "./ImportJobRepository";

export class RoutineProductRepository {
  // GET all products for a specific Routine
  async findByRoutineId(routineId: number): Promise<RoutineProduct[]> {
    const routineProducts = await RoutineProductModel.findAll({
      where: { routineId },
      order: [
        ["category", "ASC"],
        ["productId", "ASC"],
        ["id", "ASC"],
      ],
    });
    return routineProducts.map((rp: any) => this.mapToRoutineProductType(rp));
  }

  // New routine saves insert directly; they never replace or delete existing rows.
  async createManyForRoutine(
    routineId: number,
    items: Omit<CreateRoutineProductInput, "routineId">[],
    transaction: Transaction,
  ): Promise<RoutineProduct[]> {
    const rows = await RoutineProductModel.bulkCreate(
      items.map((item) => ({ routineId, ...item })),
      { transaction, returning: true },
    );
    return rows.map((row) => this.mapToRoutineProductType(row));
  }

  // Full replace of all junction rows for a routine (used on builder save / edit). 
  async replaceAllForRoutine(
    routineId: number,
    items: Omit<CreateRoutineProductInput, "routineId">[],
  ): Promise<void> {
    await sequelize.transaction(async (transaction) => {
      await RoutineProductModel.destroy({
        where: { routineId },
        transaction,
      });
      if (items.length === 0) return;
      await RoutineProductModel.bulkCreate(
        items.map((item) => ({ routineId, ...item })),
        { transaction },
      );
    });
  }

  // BATCH UPDATE: user product notes only (AM/PM text + step order).
  async updateNotesBatch(
    routineId: number,
    updates: RoutineNoteUpdateInput[],
  ): Promise<RoutineProduct[]> {
    return sequelize.transaction(async (transaction) => {
      const updated: RoutineProduct[] = [];
      for (const entry of updates) {
        const patch = toNoteOnlyPatch(entry);
        const [rows, updatedRows] = await RoutineProductModel.update(patch, {
          where: { routineId, ...(entry.routineProductId !== undefined
            ? { id: entry.routineProductId } : { productId: entry.productId }) },
          returning: true,
          transaction,
        });
        const row = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;
        // Reject inside the managed transaction so earlier updates roll back too.
        if (rows !== 1 || !row) {
          throw new RoutineProductValidationError(
            "One or more routine products could not be updated",
          );
        }
        updated.push(this.mapToRoutineProductType(row));
      }
      return updated;
    });
  }

  async updateByRoutineAndProduct(
    routineId: number,
    productId: number,
    updates: UpdateRoutineProductInput,
  ): Promise<RoutineProduct | null> {
    const [rows, updatedRows] = await RoutineProductModel.update(updates, {
      where: { routineId, productId },
      returning: true,
    });
    const updated = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;
    return rows > 0 && updated
      ? this.mapToRoutineProductType(updated)
      : null;
  }

  // GET single routine by id
  async findById(id: string): Promise<RoutineProduct | null> {
    const routineProduct = await RoutineProductModel.findByPk(parseInt(id));
    return routineProduct ? this.mapToRoutineProductType(routineProduct) : null;
  }

  // POST a routine with data
  async create(routineProductData: CreateRoutineProductInput): Promise<RoutineProduct> {
    try {
      const routineProduct =
        await RoutineProductModel.create(routineProductData);
      return this.mapToRoutineProductType(routineProduct);
    } catch (error: any) {
      if (error.name === "SequelizeUniqueConstraintError") {
        throw new Error("This product already exists in this routine.");
      }
      if (error.name === "SequelizeForeignKeyConstraintError") {
        throw new Error("Routine not found.");
      }
      throw error;
    }
  }

  // PUT updates by routineproduct id
  async update(
    id: number,
    updates: UpdateRoutineProductInput,
  ): Promise<RoutineProduct | null> {
    const [rows, [updatedRoutineProduct]] = await RoutineProductModel.update(
      updates,
      {
        where: { id },
        returning: true,
      },
    );
    return rows > 0
      ? this.mapToRoutineProductType(updatedRoutineProduct)
      : null;
  }

  // DELETEs a product from a routine
  async delete(id: number): Promise<boolean> {
    const deleted = await RoutineProductModel.destroy({ where: { id } });
    return deleted > 0;
  }

  // UPDATE product category whenever the main list changes
  async updateCategoryForProduct(
    productId: number,
    category: ProductCategory,
  ): Promise<number> {
    return withFencedImportWrite(async (transaction) => {
    const [count] = await RoutineProductModel.update(
      { category },
      {
        where: {
          productId,
          category: { [Op.ne]: category },
        },
        transaction,
      },
    );
    return count;
    });
  }

  private mapToRoutineProductType(dbRoutineProduct: any): RoutineProduct {
    return {
      id: dbRoutineProduct.id,
      routineId: dbRoutineProduct.routineId,
      productId: dbRoutineProduct.productId,
      customBrand: dbRoutineProduct.customBrand ?? null,
      customName: dbRoutineProduct.customName ?? null,
      customPrice: dbRoutineProduct.customPrice == null ? null : Number(dbRoutineProduct.customPrice),
      customCurrency: dbRoutineProduct.customCurrency ?? null,
      category: dbRoutineProduct.category,
      amNote: dbRoutineProduct.amNote,
      pmNote: dbRoutineProduct.pmNote,
      amStepOrder: dbRoutineProduct.amStepOrder,
      pmStepOrder: dbRoutineProduct.pmStepOrder,
    };
  }
}

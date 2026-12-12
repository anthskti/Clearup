import { Op, type Transaction } from "sequelize";
import sequelize from "../db";
import type { CatalogSubmissionStatus } from "../lib/catalogSubmissions";
import { CatalogSubmissionError } from "../lib/catalogSubmissions";
import { catalogSubmissionPage, groupCatalogSubmissions, submissionGroupKey } from "../lib/catalogSubmissionGroups";
import CatalogSubmission from "../models/CatalogSubmission";
import type { RoutineProduct } from "../types/routine";

export class CatalogSubmissionRepository {
  async list(status: CatalogSubmissionStatus, limit: number, offset: number) {
    // Group before filtering and pagination so one product cannot span pages/states.
    const rows = await CatalogSubmission.findAll({
      attributes: ["id", "trackingId", "brand", "name", "category", "status", "createdAt"],
    });
    return catalogSubmissionPage(rows, status, limit, offset);
  }

  private async lockQueue(transaction: Transaction) {
    // Serialize group changes with new requests, including groups with no rows yet.
    await sequelize.query("SELECT pg_advisory_xact_lock(764231902)", { transaction });
  }

  private async selectedGroups(ids: number[], transaction: Transaction) {
    await this.lockQueue(transaction);
    const rows = await CatalogSubmission.findAll({ transaction, order: [["id", "ASC"]] });
    if (ids.some(id => !rows.some(row => row.id === id))) {
      throw new CatalogSubmissionError("Some entries no longer exist. Refresh the queue.", 409);
    }
    return groupCatalogSubmissions(rows).filter(group => group.submissions.some(row => ids.includes(row.id)));
  }

  async exportSelected(ids: number[]) {
    return sequelize.transaction(async transaction => {
      const groups = await this.selectedGroups(ids, transaction);
      if (groups.some(group => group.status === "dismissed")) {
        throw new CatalogSubmissionError("Some entries are dismissed. Return them to Pending before exporting.", 409);
      }
      // Downloading a file does not mean research or import has started/completed.
      return groups.sort((a, b) => a.id - b.id).map(group => ({
        trackingId: group.trackingId, brand: group.brand, name: group.name,
      }));
    });
  }

  async setStatus(ids: number[], status: CatalogSubmissionStatus) {
    await sequelize.transaction(async transaction => {
      const groups = await this.selectedGroups(ids, transaction);
      const memberIds = groups.flatMap(group => group.submissions.map(row => row.id));
      await CatalogSubmission.update({ status }, { where: { id: { [Op.in]: memberIds } }, transaction });
    });
  }

  async createForCustomItems(items: RoutineProduct[], transaction: Transaction): Promise<void> {
    const customItems = items.filter(item => item.productId === null);
    if (!customItems.length) return;
    await this.lockQueue(transaction);
    const groups = groupCatalogSubmissions(await CatalogSubmission.findAll({ transaction }));
    const statuses = new Map(groups.map(group => [submissionGroupKey(group.brand, group.name), group.status]));
    const submissions = customItems.map(item => ({
      sourceRoutineProductId: item.id,
      brand: item.customBrand!,
      name: item.customName!,
      category: item.category,
      status: statuses.get(submissionGroupKey(item.customBrand!, item.customName!)) ?? "pending",
    }));
    await CatalogSubmission.bulkCreate(submissions, { transaction });
  }
}

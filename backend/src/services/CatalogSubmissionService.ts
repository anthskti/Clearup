import { CatalogSubmissionRepository } from "../repositories/CatalogSubmissionRepository";
import { submissionsCsv } from "../lib/catalogSubmissions";
import type { CatalogSubmissionStatus } from "../lib/catalogSubmissions";

export class CatalogSubmissionService {
  private repository = new CatalogSubmissionRepository();

  list(status: CatalogSubmissionStatus, limit: number, offset: number) {
    return this.repository.list(status, limit, offset);
  }

  async export(ids: number[]) {
    const rows = await this.repository.exportSelected(ids);
    return submissionsCsv(rows);
  }

  setStatus(ids: number[], status: CatalogSubmissionStatus) {
    return this.repository.setStatus(ids, status);
  }
}

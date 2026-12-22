import type { Request, Response } from "express";
import { CatalogSubmissionService } from "../services/CatalogSubmissionService";
import { CatalogSubmissionError, isCatalogSubmissionStatus, parseSubmissionIds } from "../lib/catalogSubmissions";
import { handleInternalError } from "../lib/httpError";

export class CatalogSubmissionController {
  private service = new CatalogSubmissionService();

  async list(req: Request, res: Response) {
    try {
      const status = req.query.status ?? "pending";
      if (!isCatalogSubmissionStatus(status)) {
        throw new CatalogSubmissionError("Invalid submission status.");
      }
      const parsePage = (raw: unknown, fallback: number) => raw === undefined ? fallback
        : typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
      const limit = parsePage(req.query.limit, 50);
      const offset = parsePage(req.query.offset, 0);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
          !Number.isSafeInteger(offset) || offset < 0 || offset > 10_000_000) {
        throw new CatalogSubmissionError("limit must be 1–100; offset must be 0–10000000.");
      }
      res.setHeader("Cache-Control", "no-store");
      res.json(await this.service.list(status, limit, offset));
    } catch (error) { this.respondError(res, error); }
  }

  async export(req: Request, res: Response) {
    try {
      const ids = parseSubmissionIds(req.body?.ids);
      const csv = await this.service.export(ids);
      res.setHeader("Cache-Control", "no-store");
      res.attachment("clearup-catalog-submissions.csv").type("text/csv").send(csv);
    } catch (error) { this.respondError(res, error); }
  }

  async setStatus(req: Request, res: Response) {
    try {
      const ids = parseSubmissionIds(req.body?.ids);
      const status = req.body?.status;
      if (!isCatalogSubmissionStatus(status)) throw new CatalogSubmissionError("Invalid submission status.");
      await this.service.setStatus(ids, status);
      res.json({ updated: ids.length });
    } catch (error) { this.respondError(res, error); }
  }

  private respondError(res: Response, error: unknown) {
    if (error instanceof CatalogSubmissionError) { res.status(error.status).json({ error: error.message }); return; }
    handleInternalError(res, "catalog-submissions", error);
  }
}

import type { ProductCategory } from "@/types/product";

export type CatalogSubmissionStatus = "pending" | "researching" | "needs_research" | "completed" | "dismissed";
export interface CatalogSubmission {
  id: number;
  trackingId: string;
  brand: string;
  name: string;
  category: ProductCategory;
  status: CatalogSubmissionStatus;
  createdAt: string;
  submissionCount: number;
  submissions: { id: number; trackingId: string; createdAt: string }[];
}
export interface CatalogSubmissionPage {
  submissions: CatalogSubmission[];
  total: number;
  counts: Record<CatalogSubmissionStatus, number>;
}

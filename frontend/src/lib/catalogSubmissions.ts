import { mutationHeaders } from "@/lib/mutationHeaders";
import type { CatalogSubmissionPage, CatalogSubmissionStatus } from "@/types/catalogSubmission";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5050";

async function checkResponse(response: Response): Promise<Response> {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Could not update the catalog review queue.");
  }
  return response;
}

export async function getCatalogSubmissions(status: CatalogSubmissionStatus, offset: number, signal: AbortSignal): Promise<CatalogSubmissionPage> {
  const response = await fetch(`${API_URL}/api/catalog-submissions?status=${status}&limit=50&offset=${offset}`, {
    credentials: "include", cache: "no-store", signal,
  });
  return (await checkResponse(response)).json();
}

export async function setCatalogSubmissionStatus(ids: number[], status: CatalogSubmissionStatus): Promise<void> {
  await checkResponse(await fetch(`${API_URL}/api/catalog-submissions/status`, {
    method: "PATCH", credentials: "include", cache: "no-store",
    headers: mutationHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ ids, status }),
  }));
}

export async function exportCatalogSubmissions(ids: number[]): Promise<Blob> {
  const response = await checkResponse(await fetch(`${API_URL}/api/catalog-submissions/export`, {
    method: "POST", credentials: "include", cache: "no-store",
    headers: mutationHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ ids }),
  }));
  return response.blob();
}

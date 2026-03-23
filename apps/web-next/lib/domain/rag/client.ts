import { bearerHeaders, parseJsonResponse, type ApiResult } from "../http-result";
import type { RetrievalChunk } from "./types";

export async function retrieveRagChunks(
  apiBase: string,
  tenantId: string,
  token: string,
  query: string,
  microArea?: string | null,
): Promise<ApiResult<RetrievalChunk[]>> {
  const search = new URLSearchParams({ query });
  if (microArea) search.set("micro_area", microArea);
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/rag/retrieve?${search.toString()}`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<RetrievalChunk[]>(res);
}

import { bearerHeaders, parseJsonResponse, type ApiResult } from "../http-result";
import type { Receivable, ReceivableCreateInput, ReceivablePatchInput } from "./types";

export async function listReceivables(
  apiBase: string,
  tenantId: string,
  token: string,
  options?: { status?: string; limit?: number },
): Promise<ApiResult<Receivable[]>> {
  const q = new URLSearchParams();
  if (options?.status) q.set("status_filter", options.status);
  if (options?.limit != null) q.set("limit", String(options.limit));
  const qs = q.toString();
  const url = `${apiBase}/v1/tenants/${tenantId}/receivables${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { headers: bearerHeaders(token) });
  return parseJsonResponse<Receivable[]>(res);
}

export async function createReceivable(
  apiBase: string,
  tenantId: string,
  token: string,
  body: ReceivableCreateInput,
): Promise<ApiResult<Receivable>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/receivables`, {
    method: "POST",
    headers: bearerHeaders(token, true),
    body: JSON.stringify(body),
  });
  return parseJsonResponse<Receivable>(res);
}

export async function patchReceivable(
  apiBase: string,
  tenantId: string,
  token: string,
  receivableId: string,
  body: ReceivablePatchInput,
): Promise<ApiResult<Receivable>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/receivables/${receivableId}`, {
    method: "PATCH",
    headers: bearerHeaders(token, true),
    body: JSON.stringify(body),
  });
  return parseJsonResponse<Receivable>(res);
}

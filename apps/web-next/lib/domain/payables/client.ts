import { bearerHeaders, parseJsonResponse, type ApiResult } from "../http-result";
import type { Payable, PayableCreateInput, PayablePatchInput } from "./types";

export async function listPayables(
  apiBase: string,
  tenantId: string,
  token: string,
  options?: { status?: string; limit?: number },
): Promise<ApiResult<Payable[]>> {
  const q = new URLSearchParams();
  if (options?.status) q.set("status_filter", options.status);
  if (options?.limit != null) q.set("limit", String(options.limit));
  const qs = q.toString();
  const url = `${apiBase}/v1/tenants/${tenantId}/payables${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { headers: bearerHeaders(token) });
  return parseJsonResponse<Payable[]>(res);
}

export async function createPayable(
  apiBase: string,
  tenantId: string,
  token: string,
  body: PayableCreateInput,
): Promise<ApiResult<Payable>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/payables`, {
    method: "POST",
    headers: bearerHeaders(token, true),
    body: JSON.stringify(body),
  });
  return parseJsonResponse<Payable>(res);
}

export async function patchPayable(
  apiBase: string,
  tenantId: string,
  token: string,
  payableId: string,
  body: PayablePatchInput,
): Promise<ApiResult<Payable>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/payables/${payableId}`, {
    method: "PATCH",
    headers: bearerHeaders(token, true),
    body: JSON.stringify(body),
  });
  return parseJsonResponse<Payable>(res);
}

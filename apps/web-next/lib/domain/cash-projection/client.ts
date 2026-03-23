import { bearerHeaders, parseJsonResponse, type ApiResult } from "../http-result";
import type { CashProjection } from "./types";

export async function getCashProjection(
  apiBase: string,
  tenantId: string,
  token: string,
  horizonDays = 30,
): Promise<ApiResult<CashProjection>> {
  const q = new URLSearchParams({ horizon_days: String(horizonDays) });
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/cash-projection?${q.toString()}`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<CashProjection>(res);
}

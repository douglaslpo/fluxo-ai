import { bearerHeaders, parseJsonResponse, type ApiResult } from "../http-result";
import type { CashForecastCreateInput, CashForecastDetail, CashForecastSummary } from "./types";

export async function listCashForecasts(
  apiBase: string,
  tenantId: string,
  token: string,
  limit = 20,
): Promise<ApiResult<CashForecastSummary[]>> {
  const q = new URLSearchParams({ limit: String(limit) });
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/forecasts?${q}`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<CashForecastSummary[]>(res);
}

export async function getCashForecast(
  apiBase: string,
  tenantId: string,
  token: string,
  forecastId: string,
): Promise<ApiResult<CashForecastDetail>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/forecasts/${encodeURIComponent(forecastId)}`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<CashForecastDetail>(res);
}

export async function createCashForecast(
  apiBase: string,
  tenantId: string,
  token: string,
  body: CashForecastCreateInput,
): Promise<ApiResult<CashForecastDetail>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/forecasts`, {
    method: "POST",
    headers: bearerHeaders(token, true),
    body: JSON.stringify({
      title: body.title,
      horizon_days: body.horizon_days ?? 30,
      notes: body.notes ?? null,
    }),
  });
  return parseJsonResponse<CashForecastDetail>(res);
}

export async function deleteCashForecast(
  apiBase: string,
  tenantId: string,
  token: string,
  forecastId: string,
): Promise<ApiResult<null>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/forecasts/${forecastId}`, {
    method: "DELETE",
    headers: bearerHeaders(token),
  });
  if (res.status === 204) return { ok: true, data: null };
  return parseJsonResponse<null>(res);
}

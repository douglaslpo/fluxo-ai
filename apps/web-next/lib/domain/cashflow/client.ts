/**
 * Cliente HTTP do módulo de caixa (M2) — ver `docs/architecture/modulos-fluxo-caixa-composicao.md`.
 */
import { bearerHeaders, parseJsonResponse, type ApiResult } from "../http-result";
import type { CashTransaction, CashTransactionCreateInput, FinancialSummary } from "./types";

export async function listCashTransactions(
  apiBase: string,
  tenantId: string,
  token: string,
): Promise<ApiResult<CashTransaction[]>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/cash-transactions`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<CashTransaction[]>(res);
}

export async function createCashTransaction(
  apiBase: string,
  tenantId: string,
  token: string,
  body: CashTransactionCreateInput,
): Promise<ApiResult<CashTransaction>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/cash-transactions`, {
    method: "POST",
    headers: bearerHeaders(token, true),
    body: JSON.stringify(body),
  });
  return parseJsonResponse<CashTransaction>(res);
}

export async function getFinancialSummary(
  apiBase: string,
  tenantId: string,
  token: string,
): Promise<ApiResult<FinancialSummary>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/financial-summary`, {
    headers: bearerHeaders(token),
  });
  return parseJsonResponse<FinancialSummary>(res);
}

/** Contratos alinhados à API `cash-transactions` e `financial-summary` (módulo M2). */

import type { ApiError, ApiOk, ApiResult } from "../http-result";

export type CashTransaction = {
  id: string;
  tenant_id: string;
  type: "inflow" | "outflow";
  amount: string;
  category: string;
  occurred_at: string;
  description: string | null;
  created_at: string;
};

export type FinancialSummary = {
  tenant_id: string;
  from_date: string | null;
  to_date: string | null;
  inflow_total: string;
  outflow_total: string;
  net_balance: string;
  transactions_count: number;
};

export type CashTransactionCreateInput = {
  type: "inflow" | "outflow";
  amount: number;
  category: string;
  occurred_at: string;
  description?: string | null;
};

/** @deprecated use `ApiResult` de `lib/domain/http-result` */
export type CashflowApiError = ApiError;
/** @deprecated use `ApiOk` */
export type CashflowApiOk<T> = ApiOk<T>;
/** Alias histórico — preferir `ApiResult<T>`. */
export type CashflowResult<T> = ApiResult<T>;

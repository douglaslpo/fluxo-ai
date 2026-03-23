import { bearerHeaders, parseJsonResponse, type ApiResult } from "../http-result";
import type {
  BankLineCreateInput,
  BankReconciliationComboMatchResult,
  BankReconciliationImportResult,
  BankReconciliationLine,
  CashMatchCandidate,
  WebhookDeliveryFailure,
} from "./types";

export async function listBankReconciliationLines(
  apiBase: string,
  tenantId: string,
  token: string,
  options?: { status?: string; limit?: number },
): Promise<ApiResult<BankReconciliationLine[]>> {
  const q = new URLSearchParams();
  if (options?.status) q.set("status_filter", options.status);
  if (options?.limit != null) q.set("limit", String(options.limit));
  const qs = q.toString();
  const url = `${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { headers: bearerHeaders(token) });
  return parseJsonResponse<BankReconciliationLine[]>(res);
}

export async function createBankReconciliationLine(
  apiBase: string,
  tenantId: string,
  token: string,
  body: BankLineCreateInput,
): Promise<ApiResult<BankReconciliationLine>> {
  const res = await fetch(`${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines`, {
    method: "POST",
    headers: bearerHeaders(token, true),
    body: JSON.stringify(body),
  });
  return parseJsonResponse<BankReconciliationLine>(res);
}

export async function matchBankReconciliationLine(
  apiBase: string,
  tenantId: string,
  token: string,
  lineId: string,
  cashTransactionId: string,
  options?: { amountTolerance?: number },
): Promise<ApiResult<BankReconciliationLine>> {
  const body: Record<string, unknown> = { cash_transaction_id: cashTransactionId };
  if (options?.amountTolerance != null && options.amountTolerance > 0) {
    body.amount_tolerance = options.amountTolerance;
  }
  const res = await fetch(
    `${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines/${lineId}/match`,
    {
      method: "PATCH",
      headers: bearerHeaders(token, true),
      body: JSON.stringify(body),
    },
  );
  return parseJsonResponse<BankReconciliationLine>(res);
}

export async function dismissBankReconciliationLine(
  apiBase: string,
  tenantId: string,
  token: string,
  lineId: string,
): Promise<ApiResult<BankReconciliationLine>> {
  const res = await fetch(
    `${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines/${lineId}/dismiss`,
    { method: "PATCH", headers: bearerHeaders(token) },
  );
  return parseJsonResponse<BankReconciliationLine>(res);
}

export async function importBankReconciliationCsv(
  apiBase: string,
  tenantId: string,
  token: string,
  file: File,
): Promise<ApiResult<BankReconciliationImportResult>> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(
    `${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines/import-csv`,
    {
      method: "POST",
      headers: bearerHeaders(token),
      body: fd,
    },
  );
  return parseJsonResponse<BankReconciliationImportResult>(res);
}

export async function getBankMatchCandidates(
  apiBase: string,
  tenantId: string,
  token: string,
  lineId: string,
  options?: {
    dateWindowDays?: number;
    requireTextMatch?: boolean;
    limit?: number;
    amountTolerance?: number;
    labelWordSimilarityMin?: number;
  },
): Promise<ApiResult<CashMatchCandidate[]>> {
  const q = new URLSearchParams();
  if (options?.dateWindowDays != null) q.set("date_window_days", String(options.dateWindowDays));
  if (options?.requireTextMatch === true) q.set("require_text_match", "true");
  if (options?.limit != null) q.set("limit", String(options.limit));
  if (options?.amountTolerance != null && options.amountTolerance > 0) {
    q.set("amount_tolerance", String(options.amountTolerance));
  }
  if (options?.labelWordSimilarityMin != null && options.labelWordSimilarityMin > 0) {
    q.set("label_word_similarity_min", String(options.labelWordSimilarityMin));
  }
  const qs = q.toString();
  const res = await fetch(
    `${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines/${lineId}/match-candidates${qs ? `?${qs}` : ""}`,
    { headers: bearerHeaders(token) },
  );
  return parseJsonResponse<CashMatchCandidate[]>(res);
}

export async function importBankReconciliationOfx(
  apiBase: string,
  tenantId: string,
  token: string,
  file: File,
): Promise<ApiResult<BankReconciliationImportResult>> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(
    `${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines/import-ofx`,
    {
      method: "POST",
      headers: bearerHeaders(token),
      body: fd,
    },
  );
  return parseJsonResponse<BankReconciliationImportResult>(res);
}

/** Concilia 2–25 linhas pendentes ao mesmo `cash_transaction_id` em uma única transação na API. */
export async function postBankReconciliationBatchMatch(
  apiBase: string,
  tenantId: string,
  token: string,
  body: {
    line_ids: string[];
    cash_transaction_id: string;
    amount_tolerance?: number;
  },
): Promise<ApiResult<BankReconciliationLine[]>> {
  const payload: Record<string, unknown> = {
    line_ids: body.line_ids,
    cash_transaction_id: body.cash_transaction_id,
  };
  if (body.amount_tolerance != null && body.amount_tolerance > 0) {
    payload.amount_tolerance = body.amount_tolerance;
  }
  const res = await fetch(
    `${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines/match-batch`,
    {
      method: "POST",
      headers: bearerHeaders(token, true),
      body: JSON.stringify(payload),
    },
  );
  return parseJsonResponse<BankReconciliationLine[]>(res);
}

export async function postBankReconciliationComboMatch(
  apiBase: string,
  tenantId: string,
  token: string,
  body: {
    line_ids: string[];
    date_window_days?: number;
    amount_tolerance?: number;
    require_text_match?: boolean;
    label_word_similarity_min?: number;
    limit?: number;
  },
): Promise<ApiResult<BankReconciliationComboMatchResult>> {
  const res = await fetch(
    `${apiBase}/v1/tenants/${tenantId}/bank-reconciliation-lines/match-combo-candidates`,
    {
      method: "POST",
      headers: bearerHeaders(token, true),
      body: JSON.stringify({
        line_ids: body.line_ids,
        date_window_days: body.date_window_days ?? 0,
        amount_tolerance: body.amount_tolerance ?? 0,
        require_text_match: body.require_text_match ?? false,
        label_word_similarity_min: body.label_word_similarity_min ?? 0,
        limit: body.limit ?? 25,
      }),
    },
  );
  return parseJsonResponse<BankReconciliationComboMatchResult>(res);
}

export async function listTenantWebhookDeliveryFailures(
  apiBase: string,
  tenantId: string,
  token: string,
  options?: { limit?: number },
): Promise<ApiResult<WebhookDeliveryFailure[]>> {
  const q = new URLSearchParams();
  if (options?.limit != null) q.set("limit", String(options.limit));
  const qs = q.toString();
  const res = await fetch(
    `${apiBase}/v1/tenants/${tenantId}/webhook-delivery-failures${qs ? `?${qs}` : ""}`,
    { headers: bearerHeaders(token) },
  );
  return parseJsonResponse<WebhookDeliveryFailure[]>(res);
}

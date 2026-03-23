export type BankReconciliationLine = {
  id: string;
  tenant_id: string;
  label: string;
  amount: string;
  posted_at: string;
  external_id: string | null;
  status: "pending" | "matched" | "dismissed";
  cash_transaction_id: string | null;
  created_at: string;
  updated_at: string;
};

export type BankLineCreateInput = {
  label: string;
  amount: number;
  posted_at: string;
  external_id?: string | null;
};

export type BankReconciliationImportResult = {
  created: number;
  parse_errors: string[];
};

export type CashMatchCandidate = {
  id: string;
  type: string;
  amount: string;
  category: string;
  occurred_at: string;
};

export type BankReconciliationComboMatchResult = {
  combined_amount: string;
  line_count: number;
  line_ids: string[];
  reference_posted_at: string;
  candidates: CashMatchCandidate[];
};

export type WebhookDeliveryFailure = {
  id: string;
  created_at: string;
  outbox_id: string;
  tenant_id: string;
  event_type: string;
  resource_type: string;
  resource_id: string;
  attempts: number;
  last_error: string;
  dlq_error: string | null;
  primary_webhook_host: string | null;
  event_snapshot: Record<string, unknown>;
};

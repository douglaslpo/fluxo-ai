/** M3 — contas a receber. */

export type Receivable = {
  id: string;
  tenant_id: string;
  counterparty_name: string;
  description: string | null;
  amount: string;
  due_at: string;
  status: "open" | "settled" | "cancelled";
  document_id: string | null;
  cash_transaction_id: string | null;
  created_at: string;
  updated_at: string;
};

export type ReceivableCreateInput = {
  counterparty_name: string;
  description?: string | null;
  amount: number;
  due_at: string;
  document_id?: string | null;
};

export type ReceivablePatchInput = {
  status: "settled" | "cancelled";
  cash_transaction_id?: string | null;
};

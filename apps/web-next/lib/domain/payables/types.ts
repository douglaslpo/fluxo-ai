/** M4 — contas a pagar. */

export type Payable = {
  id: string;
  tenant_id: string;
  vendor_name: string;
  description: string | null;
  amount: string;
  due_at: string;
  status: "open" | "paid" | "cancelled";
  document_id: string | null;
  cash_transaction_id: string | null;
  created_at: string;
  updated_at: string;
};

export type PayableCreateInput = {
  vendor_name: string;
  description?: string | null;
  amount: number;
  due_at: string;
  document_id?: string | null;
};

export type PayablePatchInput = {
  status: "paid" | "cancelled";
  cash_transaction_id?: string | null;
};

/** Agregado M2+M3+M4 (Fase C) — leitura derivada. */

export type CashProjection = {
  tenant_id: string;
  as_of: string;
  horizon_days: number;
  cashbook_inflow_total: string;
  cashbook_outflow_total: string;
  cashbook_net_balance: string;
  cashbook_transactions_count: number;
  open_receivables_total: string;
  open_receivables_count: number;
  open_payables_total: string;
  open_payables_count: number;
  receivables_due_within_horizon: string;
  payables_due_within_horizon: string;
  indicative_net_with_horizon: string;
};

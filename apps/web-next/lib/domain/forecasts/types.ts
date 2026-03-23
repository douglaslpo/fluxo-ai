export type CashForecastSummary = {
  id: string;
  tenant_id: string;
  title: string;
  horizon_days: number;
  notes: string | null;
  created_at: string;
};

export type CashForecastDetail = {
  id: string;
  tenant_id: string;
  created_by_user_id: string;
  title: string;
  horizon_days: number;
  notes: string | null;
  snapshot: Record<string, unknown>;
  created_at: string;
};

export type CashForecastCreateInput = {
  title: string;
  horizon_days?: number;
  notes?: string | null;
};

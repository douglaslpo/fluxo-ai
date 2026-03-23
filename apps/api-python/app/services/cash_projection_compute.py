"""Cálculo agregado M2+M3+M4 reutilizado por `cash_projection` e `forecasts`."""

from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from psycopg.errors import UndefinedTable

from app.schemas import CashProjectionResponse


def compute_cash_projection(conn, tenant_id: str, horizon_days: int) -> CashProjectionResponse:
    """
    Pode levantar `UndefinedTable` se `receivables`/`payables` não existirem (migração 003).
    """
    safe_horizon = min(max(horizon_days, 1), 366)
    as_of = datetime.now(tz=timezone.utc)

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
              COALESCE(SUM(CASE WHEN type = 'inflow' THEN amount ELSE 0 END), 0) AS inflow_total,
              COALESCE(SUM(CASE WHEN type = 'outflow' THEN amount ELSE 0 END), 0) AS outflow_total,
              COUNT(*)::int AS transactions_count
            FROM cash_transactions
            WHERE tenant_id = %s
            """,
            (tenant_id,),
        )
        cash = cur.fetchone()
        inflow = Decimal(str(cash["inflow_total"]))
        outflow = Decimal(str(cash["outflow_total"]))
        net = inflow - outflow
        tx_count = int(cash["transactions_count"])

        try:
            cur.execute(
                """
                SELECT COALESCE(SUM(amount), 0) AS t, COUNT(*)::int AS c
                FROM receivables
                WHERE tenant_id = %s AND status = 'open'
                """,
                (tenant_id,),
            )
            ar_open = cur.fetchone()
            cur.execute(
                """
                SELECT COALESCE(SUM(amount), 0) AS t
                FROM receivables
                WHERE tenant_id = %s AND status = 'open'
                  AND due_at <= CURRENT_TIMESTAMP + %s::interval
                """,
                (tenant_id, f"{safe_horizon} days"),
            )
            ar_hor = cur.fetchone()
            cur.execute(
                """
                SELECT COALESCE(SUM(amount), 0) AS t, COUNT(*)::int AS c
                FROM payables
                WHERE tenant_id = %s AND status = 'open'
                """,
                (tenant_id,),
            )
            ap_open = cur.fetchone()
            cur.execute(
                """
                SELECT COALESCE(SUM(amount), 0) AS t
                FROM payables
                WHERE tenant_id = %s AND status = 'open'
                  AND due_at <= CURRENT_TIMESTAMP + %s::interval
                """,
                (tenant_id, f"{safe_horizon} days"),
            )
            ap_hor = cur.fetchone()
        except UndefinedTable:
            raise

        ar_total = Decimal(str(ar_open["t"]))
        ar_cnt = int(ar_open["c"])
        ar_due_h = Decimal(str(ar_hor["t"]))
        ap_total = Decimal(str(ap_open["t"]))
        ap_cnt = int(ap_open["c"])
        ap_due_h = Decimal(str(ap_hor["t"]))

    indicative = net + ar_due_h - ap_due_h

    return CashProjectionResponse(
        tenant_id=UUID(tenant_id),
        as_of=as_of,
        horizon_days=safe_horizon,
        cashbook_inflow_total=inflow,
        cashbook_outflow_total=outflow,
        cashbook_net_balance=net,
        cashbook_transactions_count=tx_count,
        open_receivables_total=ar_total,
        open_receivables_count=ar_cnt,
        open_payables_total=ap_total,
        open_payables_count=ap_cnt,
        receivables_due_within_horizon=ar_due_h,
        payables_due_within_horizon=ap_due_h,
        indicative_net_with_horizon=indicative,
    )

from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends

from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import FinancialSummaryResponse

router = APIRouter(tags=["financial-summary"])


@router.get("/v1/tenants/{tenant_id}/financial-summary", response_model=FinancialSummaryResponse)
def get_financial_summary(
    tenant_id: str,
    from_date: datetime | None = None,
    to_date: datetime | None = None,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> FinancialSummaryResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="cash_transactions:list",
        conn=conn,
    )

    query = """
        SELECT
          COALESCE(SUM(CASE WHEN type = 'inflow' THEN amount ELSE 0 END), 0) AS inflow_total,
          COALESCE(SUM(CASE WHEN type = 'outflow' THEN amount ELSE 0 END), 0) AS outflow_total,
          COUNT(*) AS transactions_count
        FROM cash_transactions
        WHERE tenant_id = %s
    """
    params: list = [tenant_id]
    if from_date:
        query += " AND occurred_at >= %s"
        params.append(from_date)
    if to_date:
        query += " AND occurred_at <= %s"
        params.append(to_date)

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        row = cur.fetchone()

    inflow = Decimal(str(row["inflow_total"]))
    outflow = Decimal(str(row["outflow_total"]))
    return FinancialSummaryResponse(
        tenant_id=tenant_id,
        from_date=from_date,
        to_date=to_date,
        inflow_total=inflow,
        outflow_total=outflow,
        net_balance=inflow - outflow,
        transactions_count=int(row["transactions_count"]),
    )

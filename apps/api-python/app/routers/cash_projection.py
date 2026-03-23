"""
Visao agregada de caixa + AR/AP (Fase C — projecao derivada).
Requer migracao 003 (tabelas receivables/payables); se ausentes, retorna erro do Postgres.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from psycopg.errors import UndefinedTable

from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import CashProjectionResponse
from app.services.cash_projection_compute import compute_cash_projection

router = APIRouter(tags=["cash-projection"])


@router.get("/v1/tenants/{tenant_id}/cash-projection", response_model=CashProjectionResponse)
def get_cash_projection(
    tenant_id: str,
    horizon_days: int = 30,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> CashProjectionResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="cash_transactions:list",
        conn=conn,
    )
    try:
        return compute_cash_projection(conn, tenant_id, horizon_days)
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabelas AR/AP ausentes. Aplique a migracao 003_receivables_payables.sql.",
        ) from None

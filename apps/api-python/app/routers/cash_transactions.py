from datetime import datetime

from fastapi import APIRouter, Depends

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import CashTransactionCreateRequest, CashTransactionResponse
from app.services.domain_outbox import enqueue_domain_event

router = APIRouter(prefix="/v1/tenants/{tenant_id}/cash-transactions", tags=["cash-transactions"])


@router.post("", response_model=CashTransactionResponse)
def create_cash_transaction(
    tenant_id: str,
    payload: CashTransactionCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> CashTransactionResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="cash_transactions:create",
        conn=conn,
    )

    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO cash_transactions (tenant_id, type, amount, category, occurred_at, description)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id, tenant_id, type, amount, category, occurred_at, description, created_at
            """,
            (
                tenant_id,
                payload.type,
                payload.amount,
                payload.category,
                payload.occurred_at,
                payload.description,
            ),
        )
        row = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="cash_transaction.created",
            resource_type="cash_transaction",
            resource_id=str(row["id"]),
            details={"type": payload.type, "amount": str(payload.amount), "category": payload.category},
        )
    enqueue_domain_event(
        conn,
        tenant_id=tenant_id,
        event_type="cashflow.cash_transaction.created",
        resource_type="cash_transaction",
        resource_id=str(row["id"]),
        payload={
            "type": payload.type,
            "amount": str(payload.amount),
            "category": payload.category,
        },
    )
    conn.commit()
    return CashTransactionResponse(**row)


@router.get("", response_model=list[CashTransactionResponse])
def list_cash_transactions(
    tenant_id: str,
    from_date: datetime | None = None,
    to_date: datetime | None = None,
    limit: int = 50,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[CashTransactionResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="cash_transactions:list",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 200)

    query = """
        SELECT id, tenant_id, type, amount, category, occurred_at, description, created_at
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

    query += " ORDER BY occurred_at DESC LIMIT %s"
    params.append(safe_limit)

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        rows = cur.fetchall()

    return [CashTransactionResponse(**row) for row in rows]

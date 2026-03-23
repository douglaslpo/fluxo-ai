from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import PayableCreateRequest, PayablePatchRequest, PayableResponse
from app.services.domain_outbox import enqueue_domain_event

router = APIRouter(prefix="/v1/tenants/{tenant_id}/payables", tags=["payables"])


def _ensure_document_in_tenant(conn, tenant_id: str, document_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT 1 FROM documents WHERE id = %s AND tenant_id = %s",
            (document_id, tenant_id),
        )
        if not cur.fetchone():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="document_id invalido para este tenant",
            )


def _ensure_cash_tx_in_tenant(conn, tenant_id: str, tx_id: str, expected_type: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT type FROM cash_transactions WHERE id = %s AND tenant_id = %s",
            (tx_id, tenant_id),
        )
        row = cur.fetchone()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="cash_transaction_id invalido para este tenant",
        )
    if row["type"] != expected_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Lancamento de caixa deve ser '{expected_type}' para este titulo",
        )


@router.post("", response_model=PayableResponse)
def create_payable(
    tenant_id: str,
    payload: PayableCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> PayableResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="payables:create",
        conn=conn,
    )
    if payload.document_id:
        _ensure_document_in_tenant(conn, tenant_id, str(payload.document_id))

    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO payables (
              tenant_id, vendor_name, description, amount, due_at, status, document_id
            )
            VALUES (%s, %s, %s, %s, %s, 'open', %s)
            RETURNING id, tenant_id, vendor_name, description, amount, due_at, status,
                      document_id, cash_transaction_id, created_at, updated_at
            """,
            (
                tenant_id,
                payload.vendor_name,
                payload.description,
                payload.amount,
                payload.due_at,
                str(payload.document_id) if payload.document_id else None,
            ),
        )
        row = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="payable.created",
            resource_type="payable",
            resource_id=str(row["id"]),
            details={"amount": str(payload.amount), "vendor": payload.vendor_name},
        )
    enqueue_domain_event(
        conn,
        tenant_id=tenant_id,
        event_type="cashflow.payable.created",
        resource_type="payable",
        resource_id=str(row["id"]),
        payload={
            "vendor_name": payload.vendor_name,
            "amount": str(payload.amount),
            "due_at": payload.due_at.isoformat(),
        },
    )
    conn.commit()
    return PayableResponse(**row)


@router.get("", response_model=list[PayableResponse])
def list_payables(
    tenant_id: str,
    status_filter: str | None = None,
    limit: int = 50,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[PayableResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="payables:list",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 200)
    query = """
        SELECT id, tenant_id, vendor_name, description, amount, due_at, status,
               document_id, cash_transaction_id, created_at, updated_at
        FROM payables
        WHERE tenant_id = %s
    """
    params: list = [tenant_id]
    if status_filter:
        if status_filter not in ("open", "paid", "cancelled"):
            raise HTTPException(status_code=400, detail="status invalido")
        query += " AND status = %s"
        params.append(status_filter)
    query += " ORDER BY due_at ASC LIMIT %s"
    params.append(safe_limit)

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        rows = cur.fetchall()
    return [PayableResponse(**r) for r in rows]


@router.patch("/{payable_id}", response_model=PayableResponse)
def patch_payable(
    tenant_id: str,
    payable_id: str,
    payload: PayablePatchRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> PayableResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="payables:update",
        conn=conn,
    )

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, status FROM payables
            WHERE id = %s AND tenant_id = %s
            FOR UPDATE
            """,
            (payable_id, tenant_id),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Titulo nao encontrado")
        if row["status"] != "open":
            raise HTTPException(status_code=409, detail="Titulo nao esta aberto")

        new_status = payload.status
        cash_id: str | None = str(payload.cash_transaction_id) if payload.cash_transaction_id else None

        if new_status == "paid" and cash_id:
            _ensure_cash_tx_in_tenant(conn, tenant_id, cash_id, "outflow")
        if new_status == "cancelled":
            cash_id = None

        cur.execute(
            """
            UPDATE payables
            SET status = %s,
                cash_transaction_id = %s,
                updated_at = NOW()
            WHERE id = %s AND tenant_id = %s
            RETURNING id, tenant_id, vendor_name, description, amount, due_at, status,
                      document_id, cash_transaction_id, created_at, updated_at
            """,
            (new_status, cash_id, payable_id, tenant_id),
        )
        updated = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="payable.updated",
            resource_type="payable",
            resource_id=payable_id,
            details={"status": new_status, "cash_transaction_id": cash_id},
        )
    if new_status == "paid":
        enqueue_domain_event(
            conn,
            tenant_id=tenant_id,
            event_type="cashflow.payable.paid",
            resource_type="payable",
            resource_id=payable_id,
            payload={
                "cash_transaction_id": cash_id,
                "amount": str(updated["amount"]),
            },
        )
    elif new_status == "cancelled":
        enqueue_domain_event(
            conn,
            tenant_id=tenant_id,
            event_type="cashflow.payable.cancelled",
            resource_type="payable",
            resource_id=payable_id,
            payload={},
        )
    conn.commit()
    return PayableResponse(**updated)

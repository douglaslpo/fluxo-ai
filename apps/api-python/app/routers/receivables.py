from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import ReceivableCreateRequest, ReceivablePatchRequest, ReceivableResponse
from app.services.domain_outbox import enqueue_domain_event

router = APIRouter(prefix="/v1/tenants/{tenant_id}/receivables", tags=["receivables"])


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


@router.post("", response_model=ReceivableResponse)
def create_receivable(
    tenant_id: str,
    payload: ReceivableCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> ReceivableResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="receivables:create",
        conn=conn,
    )
    if payload.document_id:
        _ensure_document_in_tenant(conn, tenant_id, str(payload.document_id))

    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO receivables (
              tenant_id, counterparty_name, description, amount, due_at, status, document_id
            )
            VALUES (%s, %s, %s, %s, %s, 'open', %s)
            RETURNING id, tenant_id, counterparty_name, description, amount, due_at, status,
                      document_id, cash_transaction_id, created_at, updated_at
            """,
            (
                tenant_id,
                payload.counterparty_name,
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
            action="receivable.created",
            resource_type="receivable",
            resource_id=str(row["id"]),
            details={"amount": str(payload.amount), "counterparty": payload.counterparty_name},
        )
    enqueue_domain_event(
        conn,
        tenant_id=tenant_id,
        event_type="cashflow.receivable.created",
        resource_type="receivable",
        resource_id=str(row["id"]),
        payload={
            "counterparty_name": payload.counterparty_name,
            "amount": str(payload.amount),
            "due_at": payload.due_at.isoformat(),
        },
    )
    conn.commit()
    return ReceivableResponse(**row)


@router.get("", response_model=list[ReceivableResponse])
def list_receivables(
    tenant_id: str,
    status_filter: str | None = None,
    limit: int = 50,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[ReceivableResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="receivables:list",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 200)
    query = """
        SELECT id, tenant_id, counterparty_name, description, amount, due_at, status,
               document_id, cash_transaction_id, created_at, updated_at
        FROM receivables
        WHERE tenant_id = %s
    """
    params: list = [tenant_id]
    if status_filter:
        if status_filter not in ("open", "settled", "cancelled"):
            raise HTTPException(status_code=400, detail="status invalido")
        query += " AND status = %s"
        params.append(status_filter)
    query += " ORDER BY due_at ASC LIMIT %s"
    params.append(safe_limit)

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        rows = cur.fetchall()
    return [ReceivableResponse(**r) for r in rows]


@router.patch("/{receivable_id}", response_model=ReceivableResponse)
def patch_receivable(
    tenant_id: str,
    receivable_id: str,
    payload: ReceivablePatchRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> ReceivableResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="receivables:update",
        conn=conn,
    )

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, status FROM receivables
            WHERE id = %s AND tenant_id = %s
            FOR UPDATE
            """,
            (receivable_id, tenant_id),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Titulo nao encontrado")
        if row["status"] != "open":
            raise HTTPException(status_code=409, detail="Titulo nao esta aberto")

        new_status = payload.status
        cash_id: str | None = str(payload.cash_transaction_id) if payload.cash_transaction_id else None

        if new_status == "settled" and cash_id:
            _ensure_cash_tx_in_tenant(conn, tenant_id, cash_id, "inflow")
        if new_status == "cancelled":
            cash_id = None

        cur.execute(
            """
            UPDATE receivables
            SET status = %s,
                cash_transaction_id = %s,
                updated_at = NOW()
            WHERE id = %s AND tenant_id = %s
            RETURNING id, tenant_id, counterparty_name, description, amount, due_at, status,
                      document_id, cash_transaction_id, created_at, updated_at
            """,
            (new_status, cash_id, receivable_id, tenant_id),
        )
        updated = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="receivable.updated",
            resource_type="receivable",
            resource_id=receivable_id,
            details={"status": new_status, "cash_transaction_id": cash_id},
        )
    if new_status == "settled":
        enqueue_domain_event(
            conn,
            tenant_id=tenant_id,
            event_type="cashflow.receivable.settled",
            resource_type="receivable",
            resource_id=receivable_id,
            payload={
                "cash_transaction_id": cash_id,
                "amount": str(updated["amount"]),
            },
        )
    elif new_status == "cancelled":
        enqueue_domain_event(
            conn,
            tenant_id=tenant_id,
            event_type="cashflow.receivable.cancelled",
            resource_type="receivable",
            resource_id=receivable_id,
            payload={},
        )
    conn.commit()
    return ReceivableResponse(**updated)

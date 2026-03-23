from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import write_audit_log
from app.auth import get_current_user, require_platform_admin, require_tenant_action
from app.db import get_conn
from app.schemas import TicketCreateRequest, TicketResponse, TicketUpdateRequest

router = APIRouter(tags=["tickets"])


@router.post("/v1/tenants/{tenant_id}/tickets", response_model=TicketResponse)
def create_ticket(
    tenant_id: str,
    payload: TicketCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> TicketResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="tickets:create",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO tickets (tenant_id, created_by_user_id, title, description, priority)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, tenant_id, created_by_user_id, title, description, status, priority, assigned_admin_user_id, created_at, updated_at
            """,
            (tenant_id, str(current_user["id"]), payload.title, payload.description, payload.priority),
        )
        row = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="ticket.created",
            resource_type="ticket",
            resource_id=str(row["id"]),
            details={"priority": payload.priority, "title": payload.title},
        )
    conn.commit()
    return TicketResponse(**row)


@router.get("/v1/tenants/{tenant_id}/tickets", response_model=list[TicketResponse])
def list_tickets(tenant_id: str, current_user=Depends(get_current_user), conn=Depends(get_conn)) -> list[TicketResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="tickets:list",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, created_by_user_id, title, description, status, priority, assigned_admin_user_id, created_at, updated_at
            FROM tickets
            WHERE tenant_id = %s
            ORDER BY created_at DESC
            """,
            (tenant_id,),
        )
        rows = cur.fetchall()
    return [TicketResponse(**row) for row in rows]


@router.get("/v1/admin/tickets", response_model=list[TicketResponse])
def list_all_tickets(current_user=Depends(get_current_user), conn=Depends(get_conn)) -> list[TicketResponse]:
    require_platform_admin(current_user)
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, created_by_user_id, title, description, status, priority, assigned_admin_user_id, created_at, updated_at
            FROM tickets
            ORDER BY created_at DESC
            LIMIT 200
            """
        )
        rows = cur.fetchall()
    return [TicketResponse(**row) for row in rows]


@router.patch("/v1/admin/tickets/{ticket_id}", response_model=TicketResponse)
def update_ticket_as_admin(
    ticket_id: str,
    payload: TicketUpdateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> TicketResponse:
    require_platform_admin(current_user)
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE tickets
            SET status = %s, assigned_admin_user_id = %s, updated_at = NOW()
            WHERE id = %s
            RETURNING id, tenant_id, created_by_user_id, title, description, status, priority, assigned_admin_user_id, created_at, updated_at
            """,
            (payload.status, str(current_user["id"]), ticket_id),
        )
        row = cur.fetchone()

    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket nao encontrado")
    write_audit_log(
        conn,
        tenant_id=str(row["tenant_id"]),
        actor_user_id=str(current_user["id"]),
        action="ticket.updated_by_admin",
        resource_type="ticket",
        resource_id=str(row["id"]),
        details={"status": payload.status},
    )
    conn.commit()
    return TicketResponse(**row)

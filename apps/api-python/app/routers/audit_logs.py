from datetime import datetime

from fastapi import APIRouter, Depends

from app.auth import get_current_user, require_platform_admin, require_tenant_action
from app.db import get_conn
from app.schemas import AuditLogResponse

router = APIRouter(tags=["audit-logs"])


@router.get("/v1/tenants/{tenant_id}/audit-logs", response_model=list[AuditLogResponse])
def list_tenant_audit_logs(
    tenant_id: str,
    action: str | None = None,
    from_date: datetime | None = None,
    to_date: datetime | None = None,
    limit: int = 100,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[AuditLogResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 500)

    query = """
        SELECT id, tenant_id, actor_user_id, action, resource_type, resource_id, details, created_at
        FROM audit_logs
        WHERE tenant_id = %s
    """
    params: list = [tenant_id]
    if action:
        query += " AND action = %s"
        params.append(action)
    if from_date:
        query += " AND created_at >= %s"
        params.append(from_date)
    if to_date:
        query += " AND created_at <= %s"
        params.append(to_date)
    query += " ORDER BY created_at DESC LIMIT %s"
    params.append(safe_limit)

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        rows = cur.fetchall()
    return [AuditLogResponse(**row) for row in rows]


@router.get("/v1/admin/audit-logs", response_model=list[AuditLogResponse])
def list_platform_audit_logs(
    limit: int = 200,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[AuditLogResponse]:
    require_platform_admin(current_user)
    safe_limit = min(max(limit, 1), 500)
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, actor_user_id, action, resource_type, resource_id, details, created_at
            FROM audit_logs
            ORDER BY created_at DESC
            LIMIT %s
            """,
            (safe_limit,),
        )
        rows = cur.fetchall()
    return [AuditLogResponse(**row) for row in rows]

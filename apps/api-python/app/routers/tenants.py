from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import MembershipResponse, MembershipUpsertRequest, TenantCreateRequest, TenantResponse

router = APIRouter(prefix="/v1/tenants", tags=["tenants"])


@router.post("", response_model=TenantResponse)
def create_tenant(
    payload: TenantCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> TenantResponse:
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM tenants WHERE slug = %s", (payload.slug,))
        exists = cur.fetchone()
        if exists:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Slug ja existe")

        cur.execute(
            """
            INSERT INTO tenants (slug, name)
            VALUES (%s, %s)
            RETURNING id, slug, name, created_at
            """,
            (payload.slug, payload.name),
        )
        tenant = cur.fetchone()

        cur.execute(
            """
            INSERT INTO memberships (tenant_id, user_id, role)
            VALUES (%s, %s, 'owner')
            ON CONFLICT (tenant_id, user_id) DO NOTHING
            """,
            (str(tenant["id"]), str(current_user["id"])),
        )
        write_audit_log(
            conn,
            tenant_id=str(tenant["id"]),
            actor_user_id=str(current_user["id"]),
            action="tenant.created",
            resource_type="tenant",
            resource_id=str(tenant["id"]),
            details={"slug": payload.slug, "name": payload.name},
        )
    conn.commit()
    return TenantResponse(**tenant)


@router.get("/my", response_model=list[TenantResponse])
def list_my_tenants(current_user=Depends(get_current_user), conn=Depends(get_conn)) -> list[TenantResponse]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT t.id, t.slug, t.name, t.created_at
            FROM tenants t
            JOIN memberships m ON m.tenant_id = t.id
            WHERE m.user_id = %s
            ORDER BY t.created_at DESC
            """,
            (str(current_user["id"]),),
        )
        rows = cur.fetchall()
    return [TenantResponse(**row) for row in rows]


@router.get("/{tenant_id}/membership", response_model=MembershipResponse)
def my_membership(tenant_id: str, current_user=Depends(get_current_user), conn=Depends(get_conn)) -> MembershipResponse:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT tenant_id, user_id, role
            FROM memberships
            WHERE tenant_id = %s AND user_id = %s
            """,
            (tenant_id, str(current_user["id"])),
        )
        row = cur.fetchone()

    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membership nao encontrada")
    return MembershipResponse(**row)


@router.put("/{tenant_id}/memberships", response_model=MembershipResponse)
def upsert_membership(
    tenant_id: str,
    payload: MembershipUpsertRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> MembershipResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="memberships:manage",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO users (email, full_name)
            VALUES (%s, %s)
            ON CONFLICT (email)
            DO UPDATE SET full_name = EXCLUDED.full_name
            RETURNING id
            """,
            (payload.user_email, payload.full_name),
        )
        user = cur.fetchone()

        cur.execute(
            """
            INSERT INTO memberships (tenant_id, user_id, role)
            VALUES (%s, %s, %s)
            ON CONFLICT (tenant_id, user_id)
            DO UPDATE SET role = EXCLUDED.role
            RETURNING tenant_id, user_id, role
            """,
            (tenant_id, str(user["id"]), payload.role),
        )
        membership = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="membership.upserted",
            resource_type="membership",
            resource_id=f"{tenant_id}:{user['id']}",
            details={"role": payload.role, "user_email": payload.user_email},
        )
    conn.commit()
    return MembershipResponse(**membership)

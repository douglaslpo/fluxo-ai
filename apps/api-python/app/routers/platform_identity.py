"""
Operações de identidade em nível de plataforma (admin global).
Permite gerir tenants e memberships sem o admin ser membro do tenant.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from psycopg.errors import UndefinedTable

from app.audit import write_audit_log
from app.auth import get_current_user, require_platform_admin
from app.db import get_conn
from app.schemas import (
    MembershipListItemResponse,
    MembershipResponse,
    MembershipUpsertRequest,
    PlatformTenantCreateRequest,
    RegistrationApproveResponse,
    RegistrationRejectRequest,
    RegistrationRequestListItem,
    TenantResponse,
)

router = APIRouter(prefix="/v1/platform", tags=["platform"])


@router.get("/tenants", response_model=list[TenantResponse])
def platform_list_tenants(
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[TenantResponse]:
    require_platform_admin(current_user)
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, slug, name, created_at
            FROM tenants
            ORDER BY created_at DESC
            """
        )
        rows = cur.fetchall()
    return [TenantResponse(**row) for row in rows]


@router.post("/tenants", response_model=TenantResponse)
def platform_create_tenant(
    payload: PlatformTenantCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> TenantResponse:
    require_platform_admin(current_user)
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM tenants WHERE slug = %s", (payload.slug,))
        if cur.fetchone():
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
            INSERT INTO users (email, full_name)
            VALUES (%s, %s)
            ON CONFLICT (email)
            DO UPDATE SET full_name = EXCLUDED.full_name
            RETURNING id
            """,
            (payload.owner_email, payload.owner_full_name),
        )
        owner = cur.fetchone()

        cur.execute(
            """
            INSERT INTO memberships (tenant_id, user_id, role)
            VALUES (%s, %s, 'owner')
            ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = 'owner'
            """,
            (str(tenant["id"]), str(owner["id"])),
        )

        write_audit_log(
            conn,
            tenant_id=str(tenant["id"]),
            actor_user_id=str(current_user["id"]),
            action="platform.tenant.created",
            resource_type="tenant",
            resource_id=str(tenant["id"]),
            details={
                "slug": payload.slug,
                "name": payload.name,
                "owner_email": str(payload.owner_email),
            },
        )
    conn.commit()
    return TenantResponse(**tenant)


@router.get("/tenants/{tenant_id}/memberships", response_model=list[MembershipListItemResponse])
def platform_list_memberships(
    tenant_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[MembershipListItemResponse]:
    require_platform_admin(current_user)
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM tenants WHERE id = %s", (tenant_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant nao encontrado")

        cur.execute(
            """
            SELECT m.tenant_id, m.user_id, m.role, u.email, u.full_name
            FROM memberships m
            JOIN users u ON u.id = m.user_id
            WHERE m.tenant_id = %s
            ORDER BY u.email
            """,
            (tenant_id,),
        )
        rows = cur.fetchall()
    return [MembershipListItemResponse(**row) for row in rows]


@router.put("/tenants/{tenant_id}/memberships", response_model=MembershipResponse)
def platform_upsert_membership(
    tenant_id: str,
    payload: MembershipUpsertRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> MembershipResponse:
    require_platform_admin(current_user)
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM tenants WHERE id = %s", (tenant_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant nao encontrado")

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
            action="platform.membership.upserted",
            resource_type="membership",
            resource_id=f"{tenant_id}:{user['id']}",
            details={"role": payload.role, "user_email": str(payload.user_email)},
        )
    conn.commit()
    return MembershipResponse(**membership)


# --- Pedidos de cadastro (aprovação admin global) ---


@router.get("/registration-requests", response_model=list[RegistrationRequestListItem])
def list_pending_registration_requests(
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[RegistrationRequestListItem]:
    require_platform_admin(current_user)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, email, full_name, status, created_at, rejection_reason
                FROM registration_requests
                WHERE status = 'pending'
                ORDER BY created_at ASC
                """
            )
            rows = cur.fetchall()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Migração 008 não aplicada (registration_requests).",
        ) from None
    return [RegistrationRequestListItem(**row) for row in rows]


@router.post(
    "/registration-requests/{request_id}/approve",
    response_model=RegistrationApproveResponse,
)
def approve_registration_request(
    request_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> RegistrationApproveResponse:
    require_platform_admin(current_user)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, email, full_name, password_hash, status
                FROM registration_requests
                WHERE id = %s
                """,
                (request_id,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado")
            if row["status"] != "pending":
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Pedido ja processado")

            email = str(row["email"]).strip().lower()
            cur.execute(
                "SELECT id, password_hash FROM users WHERE lower(email) = %s",
                (email,),
            )
            existing = cur.fetchone()
            if existing and existing.get("password_hash"):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Utilizador ja tem senha definida; rejeite o pedido duplicado.",
                )
            if existing:
                cur.execute(
                    """
                    UPDATE users
                    SET password_hash = %s, full_name = %s, is_active = TRUE
                    WHERE id = %s
                    """,
                    (row["password_hash"], row["full_name"], str(existing["id"])),
                )
                new_uid = existing["id"]
            else:
                cur.execute(
                    """
                    INSERT INTO users (email, full_name, password_hash, is_active, is_platform_admin)
                    VALUES (%s, %s, %s, TRUE, FALSE)
                    RETURNING id
                    """,
                    (email, row["full_name"], row["password_hash"]),
                )
                new_uid = cur.fetchone()["id"]

            cur.execute(
                """
                UPDATE registration_requests
                SET status = 'approved',
                    reviewed_by_user_id = %s,
                    reviewed_at = NOW(),
                    rejection_reason = NULL
                WHERE id = %s
                """,
                (str(current_user["id"]), request_id),
            )
            write_audit_log(
                conn,
                tenant_id=None,
                actor_user_id=str(current_user["id"]),
                action="platform.registration.approved",
                resource_type="registration_request",
                resource_id=request_id,
                details={"email": email, "user_id": str(new_uid)},
            )
        conn.commit()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Migração 008 não aplicada.",
        ) from None
    return RegistrationApproveResponse(user_id=new_uid)


@router.post("/registration-requests/{request_id}/reject", response_model=RegistrationRequestListItem)
def reject_registration_request(
    request_id: str,
    payload: RegistrationRejectRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> RegistrationRequestListItem:
    require_platform_admin(current_user)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, email, full_name, status, created_at, rejection_reason
                FROM registration_requests
                WHERE id = %s
                """,
                (request_id,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado")
            if row["status"] != "pending":
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Pedido ja processado")

            cur.execute(
                """
                UPDATE registration_requests
                SET status = 'rejected',
                    rejection_reason = %s,
                    reviewed_by_user_id = %s,
                    reviewed_at = NOW()
                WHERE id = %s
                RETURNING id, email, full_name, status, created_at, rejection_reason
                """,
                (payload.reason, str(current_user["id"]), request_id),
            )
            updated = cur.fetchone()
            write_audit_log(
                conn,
                tenant_id=None,
                actor_user_id=str(current_user["id"]),
                action="platform.registration.rejected",
                resource_type="registration_request",
                resource_id=request_id,
                details={"email": row["email"], "reason": payload.reason},
            )
        conn.commit()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Migração 008 não aplicada.",
        ) from None
    return RegistrationRequestListItem(**updated)

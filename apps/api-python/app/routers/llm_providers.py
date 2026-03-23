import json

from fastapi import APIRouter, Depends

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import LlmProviderResponse, LlmProviderUpsertRequest

router = APIRouter(tags=["llm-providers"])


@router.put("/v1/tenants/{tenant_id}/llm-providers", response_model=LlmProviderResponse)
def upsert_llm_provider(
    tenant_id: str,
    payload: LlmProviderUpsertRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> LlmProviderResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="llm_providers:manage",
        conn=conn,
    )

    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO llm_providers (tenant_id, provider_key, model, is_active, priority, config)
            VALUES (%s, %s, %s, %s, %s, %s::jsonb)
            ON CONFLICT (tenant_id, provider_key, model)
            DO UPDATE
            SET is_active = EXCLUDED.is_active,
                priority = EXCLUDED.priority,
                config = EXCLUDED.config
            RETURNING id, tenant_id, provider_key, model, is_active, priority, config, created_at
            """,
            (
                tenant_id,
                payload.provider_key,
                payload.model,
                payload.is_active,
                payload.priority,
                json.dumps(payload.config),
            ),
        )
        row = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="llm_provider.upserted",
            resource_type="llm_provider",
            resource_id=str(row["id"]),
            details={"provider_key": payload.provider_key, "model": payload.model, "is_active": payload.is_active},
        )
    conn.commit()
    return LlmProviderResponse(**row)


@router.get("/v1/tenants/{tenant_id}/llm-providers", response_model=list[LlmProviderResponse])
def list_llm_providers(
    tenant_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[LlmProviderResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, provider_key, model, is_active, priority, config, created_at
            FROM llm_providers
            WHERE tenant_id = %s
            ORDER BY priority ASC, created_at DESC
            """,
            (tenant_id,),
        )
        rows = cur.fetchall()
    return [LlmProviderResponse(**row) for row in rows]


@router.get("/v1/tenants/{tenant_id}/llm-providers/recommended", response_model=LlmProviderResponse)
def get_recommended_llm_provider(
    tenant_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> LlmProviderResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, provider_key, model, is_active, priority, config, created_at
            FROM llm_providers
            WHERE tenant_id = %s AND is_active = TRUE
            ORDER BY priority ASC, created_at DESC
            LIMIT 1
            """,
            (tenant_id,),
        )
        row = cur.fetchone()
    if not row:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nenhum provedor ativo configurado")
    return LlmProviderResponse(**row)


@router.get("/v1/tenants/{tenant_id}/llm-providers/fallback-chain", response_model=list[LlmProviderResponse])
def get_fallback_chain(
    tenant_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[LlmProviderResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, provider_key, model, is_active, priority, config, created_at
            FROM llm_providers
            WHERE tenant_id = %s AND is_active = TRUE
            ORDER BY priority ASC, created_at DESC
            """,
            (tenant_id,),
        )
        rows = cur.fetchall()
    return [LlmProviderResponse(**row) for row in rows]

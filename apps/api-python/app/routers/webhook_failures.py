"""Listagem e replay opcional de falhas de entrega de webhook (migracao 007)."""

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from psycopg.errors import UndefinedTable

from app.auth import get_current_user, require_platform_admin, require_tenant_action
from app.config import settings
from app.db import get_conn
from app.schemas import (
    WebhookDeliveryFailureResponse,
    WebhookReplayRequest,
    WebhookReplayResponse,
)
from app.services.webhook_http_delivery import post_json_webhook

router = APIRouter(tags=["webhook-failures"])


@router.get(
    "/v1/tenants/{tenant_id}/webhook-delivery-failures",
    response_model=list[WebhookDeliveryFailureResponse],
)
def list_tenant_webhook_delivery_failures(
    tenant_id: str,
    limit: int = Query(50, ge=1, le=200),
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[WebhookDeliveryFailureResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="webhook_failures:list",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 200)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, created_at, outbox_id, tenant_id, event_type, resource_type,
                       resource_id, attempts, last_error, dlq_error, primary_webhook_host,
                       event_snapshot
                FROM webhook_delivery_failures
                WHERE tenant_id = %s
                ORDER BY created_at DESC
                LIMIT %s
                """,
                (tenant_id, safe_limit),
            )
            rows = cur.fetchall()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela webhook_delivery_failures ausente. Aplique migracao 007.",
        ) from None
    return [WebhookDeliveryFailureResponse(**dict(r)) for r in rows]


@router.get(
    "/v1/platform/webhook-delivery-failures",
    response_model=list[WebhookDeliveryFailureResponse],
)
def list_platform_webhook_delivery_failures(
    tenant_filter: str | None = Query(
        default=None,
        alias="tenant_id",
        description="Filtrar por tenant (UUID); omitir para todos",
    ),
    limit: int = Query(100, ge=1, le=500),
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[WebhookDeliveryFailureResponse]:
    require_platform_admin(current_user)
    safe_limit = min(max(limit, 1), 500)
    try:
        with conn.cursor() as cur:
            if tenant_filter:
                cur.execute(
                    """
                    SELECT id, created_at, outbox_id, tenant_id, event_type, resource_type,
                           resource_id, attempts, last_error, dlq_error, primary_webhook_host,
                           event_snapshot
                    FROM webhook_delivery_failures
                    WHERE tenant_id = %s
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (tenant_filter, safe_limit),
                )
            else:
                cur.execute(
                    """
                    SELECT id, created_at, outbox_id, tenant_id, event_type, resource_type,
                           resource_id, attempts, last_error, dlq_error, primary_webhook_host,
                           event_snapshot
                    FROM webhook_delivery_failures
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (safe_limit,),
                )
            rows = cur.fetchall()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela webhook_delivery_failures ausente. Aplique migracao 007.",
        ) from None
    return [WebhookDeliveryFailureResponse(**dict(r)) for r in rows]


@router.post(
    "/v1/platform/webhook-delivery-failures/{failure_id}/replay",
    response_model=WebhookReplayResponse,
)
def replay_webhook_delivery_failure(
    failure_id: str,
    body: WebhookReplayRequest = Body(default=WebhookReplayRequest()),
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> WebhookReplayResponse:
    """
    Reenvia o `event_snapshot` (JSON do outbox) para uma URL HTTP. Apenas admin da plataforma.
    URL default: `FLUXO_WEBHOOK_REPLAY_URL`; opcionalmente sobrescreva no corpo (`webhook_url`).
    Autenticacao opcional: `FLUXO_WEBHOOK_REPLAY_BEARER`, `FLUXO_WEBHOOK_REPLAY_HMAC_SECRET`.
    """
    require_platform_admin(current_user)

    url = (body.webhook_url or "").strip() or (settings.webhook_replay_url or "").strip()
    if not url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Defina webhook_url no corpo ou FLUXO_WEBHOOK_REPLAY_URL na API",
        )

    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT event_snapshot
                FROM webhook_delivery_failures
                WHERE id = %s
                """,
                (failure_id,),
            )
            row = cur.fetchone()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela webhook_delivery_failures ausente. Aplique migracao 007.",
        ) from None

    if not row:
        raise HTTPException(status_code=404, detail="Registro de falha nao encontrado")

    snap = row.get("event_snapshot")
    if not isinstance(snap, dict) or not snap:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="event_snapshot invalido ou vazio",
        )

    ok, msg = post_json_webhook(
        url,
        snap,
        bearer=(settings.webhook_replay_bearer or "").strip() or None,
        hmac_secret=(settings.webhook_replay_hmac_secret or "").strip() or None,
    )
    return WebhookReplayResponse(ok=ok, message=msg)

"""
Cenarios de projeção persistidos (`cash_forecasts`) — snapshot do agregado em um instante.
"""

import json

from fastapi import APIRouter, Depends, HTTPException, status
from psycopg.errors import UndefinedTable

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import CashForecastCreateRequest, CashForecastDetailResponse, CashForecastSummaryResponse
from app.services.cash_projection_compute import compute_cash_projection
from app.services.domain_outbox import enqueue_domain_event

router = APIRouter(prefix="/v1/tenants/{tenant_id}/forecasts", tags=["forecasts"])


@router.post("", response_model=CashForecastDetailResponse)
def create_cash_forecast(
    tenant_id: str,
    payload: CashForecastCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> CashForecastDetailResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="forecasts:create",
        conn=conn,
    )
    try:
        projection = compute_cash_projection(conn, tenant_id, payload.horizon_days)
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabelas AR/AP ausentes. Aplique a migracao 003.",
        ) from None

    snapshot = projection.model_dump(mode="json")

    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO cash_forecasts (
                  tenant_id, created_by_user_id, title, horizon_days, notes, snapshot
                )
                VALUES (%s, %s, %s, %s, %s, %s::jsonb)
                RETURNING id, tenant_id, created_by_user_id, title, horizon_days, notes, snapshot, created_at
                """,
                (
                    tenant_id,
                    str(current_user["id"]),
                    payload.title,
                    payload.horizon_days,
                    payload.notes,
                    json.dumps(snapshot),
                ),
            )
            row = cur.fetchone()
            write_audit_log(
                conn,
                tenant_id=tenant_id,
                actor_user_id=str(current_user["id"]),
                action="cash_forecast.created",
                resource_type="cash_forecast",
                resource_id=str(row["id"]),
                details={"title": payload.title, "horizon_days": payload.horizon_days},
            )
        enqueue_domain_event(
            conn,
            tenant_id=tenant_id,
            event_type="cashflow.forecast.saved",
            resource_type="cash_forecast",
            resource_id=str(row["id"]),
            payload={"title": payload.title, "horizon_days": payload.horizon_days},
        )
        conn.commit()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela cash_forecasts ausente. Aplique a migracao 004_cash_forecasts.sql.",
        ) from None

    snap = row["snapshot"] if isinstance(row["snapshot"], dict) else json.loads(row["snapshot"])
    return CashForecastDetailResponse(
        id=row["id"],
        tenant_id=row["tenant_id"],
        created_by_user_id=row["created_by_user_id"],
        title=row["title"],
        horizon_days=row["horizon_days"],
        notes=row["notes"],
        snapshot=snap,
        created_at=row["created_at"],
    )


@router.get("", response_model=list[CashForecastSummaryResponse])
def list_cash_forecasts(
    tenant_id: str,
    limit: int = 30,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[CashForecastSummaryResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="forecasts:list",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 100)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, tenant_id, title, horizon_days, notes, created_at
                FROM cash_forecasts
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
            detail="Tabela cash_forecasts ausente. Aplique a migracao 004_cash_forecasts.sql.",
        ) from None

    return [CashForecastSummaryResponse(**r) for r in rows]


@router.get("/{forecast_id}", response_model=CashForecastDetailResponse)
def get_cash_forecast(
    tenant_id: str,
    forecast_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> CashForecastDetailResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="forecasts:read",
        conn=conn,
    )
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, tenant_id, created_by_user_id, title, horizon_days, notes, snapshot, created_at
                FROM cash_forecasts
                WHERE id = %s AND tenant_id = %s
                """,
                (forecast_id, tenant_id),
            )
            row = cur.fetchone()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela cash_forecasts ausente. Aplique a migracao 004_cash_forecasts.sql.",
        ) from None

    if not row:
        raise HTTPException(status_code=404, detail="Cenario nao encontrado")

    snap = row["snapshot"] if isinstance(row["snapshot"], dict) else json.loads(row["snapshot"])
    return CashForecastDetailResponse(
        id=row["id"],
        tenant_id=row["tenant_id"],
        created_by_user_id=row["created_by_user_id"],
        title=row["title"],
        horizon_days=row["horizon_days"],
        notes=row["notes"],
        snapshot=snap,
        created_at=row["created_at"],
    )


@router.delete("/{forecast_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_cash_forecast(
    tenant_id: str,
    forecast_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> None:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="forecasts:delete",
        conn=conn,
    )
    try:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM cash_forecasts WHERE id = %s AND tenant_id = %s RETURNING id",
                (forecast_id, tenant_id),
            )
            deleted = cur.fetchone()
        if not deleted:
            raise HTTPException(status_code=404, detail="Cenario nao encontrado")
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="cash_forecast.deleted",
            resource_type="cash_forecast",
            resource_id=forecast_id,
            details={},
        )
        conn.commit()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela cash_forecasts ausente. Aplique a migracao 004_cash_forecasts.sql.",
        ) from None

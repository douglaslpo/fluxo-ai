import hashlib
import json
from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from psycopg import errors as pg_errors

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.callback_security import resolve_agent_run_callback_actor
from app.config import settings
from app.db import get_conn
from app.schemas import AgentCostSummaryResponse, AgentRunCallbackRequest, AgentRunResponse

router = APIRouter(tags=["agent-runs"])

_IDEM_HEADER = "X-Fluxo-Idempotency-Key"
_IDEM_MAX_LEN = 200
_CORR_HEADER = "X-Fluxo-Correlation-Id"
_CORR_MAX_LEN = 128


def _parse_correlation_id(request: Request) -> str | None:
    raw = request.headers.get(_CORR_HEADER) or request.headers.get(_CORR_HEADER.lower())
    if raw is None or not str(raw).strip():
        return None
    return str(raw).strip()[:_CORR_MAX_LEN] or None


def _parse_idempotency_key(request: Request) -> str | None:
    raw = request.headers.get(_IDEM_HEADER) or request.headers.get(_IDEM_HEADER.lower())
    if raw is None or not str(raw).strip():
        return None
    key = str(raw).strip()
    if len(key) > _IDEM_MAX_LEN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{_IDEM_HEADER} muito longo (max {_IDEM_MAX_LEN})",
        )
    return key


def _run_row_to_response(run: dict) -> AgentRunResponse:
    row = dict(run)
    row["cost_brl"] = Decimal(str(row["cost_usd"])) * Decimal(str(settings.brl_exchange_rate))
    row["currency"] = "BRL"
    return AgentRunResponse(**row)


@router.post(
    "/v1/agents/tasks/{task_id}/runs",
    response_model=AgentRunResponse,
    responses={
        200: {
            "description": "Run criado ou replay idempotente",
            "headers": {
                "X-Fluxo-Idempotent-Replay": {
                    "description": "Presente com valor `true` quando a resposta reutiliza um run já gravado (mesma chave e mesmo corpo).",
                    "schema": {"type": "string"},
                }
            },
        },
        409: {"description": "Mesma chave de idempotência com corpo diferente"},
        503: {"description": "Migração `agent_run_idempotency` não aplicada no PostgreSQL"},
    },
)
async def callback_agent_run(
    request: Request,
    task_id: str,
    response: Response,
    conn=Depends(get_conn),
) -> AgentRunResponse:
    body_bytes = await request.body()
    try:
        payload = AgentRunCallbackRequest.model_validate_json(body_bytes)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"JSON invalido: {e!s}",
        ) from e

    idem_key = _parse_idempotency_key(request)
    correlation_id = _parse_correlation_id(request)
    body_sha256 = hashlib.sha256(body_bytes).hexdigest()

    with conn.transaction():
        actor = resolve_agent_run_callback_actor(
            body=body_bytes,
            headers=request.headers,
            conn=conn,
        )

        if str(payload.agent_task_id) != task_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="agent_task_id divergente da URL")

        with conn.cursor() as cur:
            cur.execute("SELECT id, tenant_id FROM agent_tasks WHERE id = %s", (task_id,))
            task = cur.fetchone()
            if not task:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent task nao encontrada")

        tenant_id = str(task["tenant_id"])
        actor_user_id: str | None
        if actor["auth"] == "service":
            actor_user_id = None
        else:
            current_user = actor["user"]
            require_tenant_action(
                tenant_id=tenant_id,
                user_id=str(current_user["id"]),
                action="agents:manage",
                conn=conn,
            )
            actor_user_id = str(current_user["id"])

        with conn.cursor() as cur:
            try:
                if idem_key:
                    cur.execute(
                        "SELECT pg_advisory_xact_lock(hashtext(%s::text))",
                        (f"{task_id}::{idem_key}",),
                    )
                    cur.execute(
                        """
                        SELECT body_sha256, agent_run_id
                        FROM agent_run_idempotency
                        WHERE agent_task_id = %s AND idempotency_key = %s
                        """,
                        (task_id, idem_key),
                    )
                    idem_row = cur.fetchone()
                    if idem_row:
                        if str(idem_row["body_sha256"]) != body_sha256:
                            raise HTTPException(
                                status_code=status.HTTP_409_CONFLICT,
                                detail="Idempotency-Key ja usada com corpo diferente",
                            )
                        cur.execute(
                            """
                            SELECT id, tenant_id, agent_task_id, status, output, cost_usd, created_at
                            FROM agent_runs
                            WHERE id = %s AND tenant_id = %s
                            """,
                            (str(idem_row["agent_run_id"]), tenant_id),
                        )
                        run = cur.fetchone()
                        if not run:
                            raise HTTPException(
                                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                                detail="Inconsistencia na tabela de idempotencia",
                            )
                        response.headers["X-Fluxo-Idempotent-Replay"] = "true"
                        return _run_row_to_response(run)

                cur.execute(
                    """
                    INSERT INTO agent_runs (tenant_id, agent_task_id, status, output, cost_usd)
                    VALUES (%s, %s, %s, %s::jsonb, %s)
                    RETURNING id, tenant_id, agent_task_id, status, output, cost_usd, created_at
                    """,
                    (tenant_id, task_id, payload.status, json.dumps(payload.output), payload.cost_usd),
                )
                run = cur.fetchone()
                assert run is not None

                cur.execute("UPDATE agent_tasks SET status = %s WHERE id = %s", (payload.status, task_id))

                if idem_key:
                    cur.execute(
                        """
                        INSERT INTO agent_run_idempotency (tenant_id, agent_task_id, idempotency_key, body_sha256, agent_run_id)
                        VALUES (%s, %s, %s, %s, %s)
                        """,
                        (tenant_id, task_id, idem_key, body_sha256, str(run["id"])),
                    )

                _details: dict = {
                    "agent_task_id": task_id,
                    "status": payload.status,
                    "cost_usd": str(payload.cost_usd),
                    "via": actor["auth"],
                    "callback_channel": actor.get("via"),
                    "idempotency_key": idem_key,
                }
                if correlation_id:
                    _details["correlation_id"] = correlation_id
                write_audit_log(
                    conn,
                    tenant_id=tenant_id,
                    actor_user_id=actor_user_id,
                    action="agent_run.callback_received",
                    resource_type="agent_run",
                    resource_id=str(run["id"]),
                    details=_details,
                )
            except pg_errors.UndefinedTable as e:
                if not idem_key:
                    raise
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=(
                        "Tabela agent_run_idempotency ausente. Aplique a migracao "
                        "`infra/docker/postgres/init/002_agent_run_idempotency.sql` no PostgreSQL da API Fluxo "
                        "(ou use `infra/docker/postgres/apply-002-agent-run-idempotency.ps1`). "
                        "Volumes Docker novos ja executam init em ordem (001 + 002)."
                    ),
                ) from e

    return _run_row_to_response(run)


@router.get("/v1/tenants/{tenant_id}/agents/runs", response_model=list[AgentRunResponse])
def list_agent_runs(
    tenant_id: str,
    status_filter: str | None = None,
    min_cost_usd: float | None = None,
    limit: int = 200,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[AgentRunResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="agents:manage",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 500)

    query = """
        SELECT id, tenant_id, agent_task_id, status, output, cost_usd, created_at
        FROM agent_runs
        WHERE tenant_id = %s
    """
    params: list = [tenant_id]
    if status_filter:
        query += " AND status = %s"
        params.append(status_filter)
    if min_cost_usd is not None:
        query += " AND cost_usd >= %s"
        params.append(min_cost_usd)
    query += " ORDER BY created_at DESC LIMIT %s"
    params.append(safe_limit)

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        rows = cur.fetchall()
    for row in rows:
        row["cost_brl"] = Decimal(str(row["cost_usd"])) * Decimal(str(settings.brl_exchange_rate))
        row["currency"] = "BRL"
    return [AgentRunResponse(**row) for row in rows]


@router.get("/v1/tenants/{tenant_id}/agents/cost-summary", response_model=AgentCostSummaryResponse)
def get_agent_cost_summary(
    tenant_id: str,
    from_date: datetime | None = None,
    to_date: datetime | None = None,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> AgentCostSummaryResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="agents:manage",
        conn=conn,
    )

    base_where = "WHERE tenant_id = %s"
    params: list = [tenant_id]
    if from_date:
        base_where += " AND created_at >= %s"
        params.append(from_date)
    if to_date:
        base_where += " AND created_at <= %s"
        params.append(to_date)

    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT
              COUNT(*)::int AS runs_count,
              COALESCE(SUM(cost_usd), 0)::numeric AS total_cost_usd,
              COALESCE(AVG(cost_usd), 0)::numeric AS avg_cost_usd
            FROM agent_runs
            {base_where}
            """,
            tuple(params),
        )
        summary = cur.fetchone()

        cur.execute(
            f"""
            SELECT status, COUNT(*)::int AS total
            FROM agent_runs
            {base_where}
            GROUP BY status
            """,
            tuple(params),
        )
        status_rows = cur.fetchall()

    by_status = {row["status"]: row["total"] for row in status_rows}
    total_cost_usd = Decimal(str(summary["total_cost_usd"]))
    avg_cost_usd = Decimal(str(summary["avg_cost_usd"]))
    return AgentCostSummaryResponse(
        tenant_id=tenant_id,
        from_date=from_date,
        to_date=to_date,
        runs_count=int(summary["runs_count"]),
        total_cost_usd=total_cost_usd,
        avg_cost_usd=avg_cost_usd,
        total_cost_brl=total_cost_usd * Decimal(str(settings.brl_exchange_rate)),
        avg_cost_brl=avg_cost_usd * Decimal(str(settings.brl_exchange_rate)),
        currency="BRL",
        by_status=by_status,
    )

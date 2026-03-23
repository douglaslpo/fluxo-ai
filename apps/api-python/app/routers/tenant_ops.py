from decimal import Decimal

from fastapi import APIRouter, Depends

from app.auth import get_current_user, require_tenant_action
from app.config import settings
from app.db import get_conn
from app.schemas import TenantOpsSummaryResponse

router = APIRouter(tags=["tenant-ops"])


@router.get("/v1/tenants/{tenant_id}/ops-summary", response_model=TenantOpsSummaryResponse)
def get_tenant_ops_summary(
    tenant_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> TenantOpsSummaryResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="tickets:list",
        conn=conn,
    )

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
              COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0)::int AS open_tickets,
              COALESCE(SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END), 0)::int AS in_progress_tickets
            FROM tickets
            WHERE tenant_id = %s
            """,
            (tenant_id,),
        )
        ticket_stats = cur.fetchone()

        cur.execute(
            """
            SELECT
              COALESCE(SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END), 0)::int AS running_tasks,
              COALESCE(SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END), 0)::int AS queued_tasks
            FROM agent_tasks
            WHERE tenant_id = %s
            """,
            (tenant_id,),
        )
        task_stats = cur.fetchone()

        cur.execute(
            """
            SELECT COUNT(*)::int AS active_playbooks
            FROM tenant_playbooks
            WHERE tenant_id = %s AND is_active = TRUE
            """,
            (tenant_id,),
        )
        playbook_stats = cur.fetchone()

        cur.execute(
            """
            SELECT
              COUNT(*)::int AS recent_runs_24h,
              COALESCE(SUM(cost_usd), 0)::numeric AS recent_cost_24h_usd
            FROM agent_runs
            WHERE tenant_id = %s
              AND created_at >= NOW() - INTERVAL '24 hours'
            """,
            (tenant_id,),
        )
        run_stats = cur.fetchone()

    return TenantOpsSummaryResponse(
        tenant_id=tenant_id,
        open_tickets=int(ticket_stats["open_tickets"]),
        in_progress_tickets=int(ticket_stats["in_progress_tickets"]),
        running_tasks=int(task_stats["running_tasks"]),
        queued_tasks=int(task_stats["queued_tasks"]),
        active_playbooks=int(playbook_stats["active_playbooks"]),
        recent_runs_24h=int(run_stats["recent_runs_24h"]),
        recent_cost_24h_usd=Decimal(str(run_stats["recent_cost_24h_usd"])),
        recent_cost_24h_brl=Decimal(str(run_stats["recent_cost_24h_usd"])) * Decimal(str(settings.brl_exchange_rate)),
        currency="BRL",
    )

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import close_pool, get_conn, init_pool
from app.routers.auth import router as auth_router
from app.routers.agents import router as agents_router
from app.routers.agent_runs import router as agent_runs_router
from app.routers.bank_reconciliation import router as bank_reconciliation_router
from app.routers.audit_logs import router as audit_logs_router
from app.routers.cash_projection import router as cash_projection_router
from app.routers.cash_transactions import router as cash_transactions_router
from app.routers.payables import router as payables_router
from app.routers.receivables import router as receivables_router
from app.routers.documents import router as documents_router
from app.routers.financial_summary import router as financial_summary_router
from app.routers.forecasts import router as forecasts_router
from app.routers.llm_providers import router as llm_providers_router
from app.routers.tenants import router as tenants_router
from app.routers.tenant_ops import router as tenant_ops_router
from app.routers.tickets import router as tickets_router
from app.routers.webhook_failures import router as webhook_failures_router
from app.routers.platform_identity import router as platform_identity_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_pool()
    yield
    close_pool()


app = FastAPI(
    title=settings.app_name,
    lifespan=lifespan,
    description=(
        "API multi-tenant Fluxo AI (fluxo de caixa, RAG, agentes). "
        "Integração Paperclip: dispatch em `/v1/agents/tasks/{task_id}/dispatch` "
        "(`X-Fluxo-Correlation-Id` → payload.fluxoAi.correlationId + header ao Paperclip); "
        "callback em `/v1/agents/tasks/{task_id}/runs` (API key / HMAC / usuário; idempotência "
        "`X-Fluxo-Idempotency-Key`; correlation opcional). Health DB: `/health/db`. "
        "Ver `docs/integrations/paperclip-fluxo-callback.md` e `services/paperclip-integration/README.md`."
    ),
)
# CORS: não usar allow_origins=["*"] com allow_credentials=True — o browser bloqueia (sem ACAO).
# Bearer no header funciona com origens explícitas; ajuste FLUXO_CORS_ORIGINS em produção.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router)
app.include_router(tenants_router)
app.include_router(cash_transactions_router)
app.include_router(bank_reconciliation_router)
app.include_router(receivables_router)
app.include_router(payables_router)
app.include_router(tickets_router)
app.include_router(documents_router)
app.include_router(audit_logs_router)
app.include_router(financial_summary_router)
app.include_router(cash_projection_router)
app.include_router(forecasts_router)
app.include_router(agents_router)
app.include_router(agent_runs_router)
app.include_router(llm_providers_router)
app.include_router(tenant_ops_router)
app.include_router(webhook_failures_router)
app.include_router(platform_identity_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "env": settings.env}


@app.get("/health/db")
def health_db(conn=Depends(get_conn)) -> dict[str, str | bool]:
    """
    Verifica conexão com PostgreSQL e presença da tabela `agent_run_idempotency`
    (necessária para callbacks com `X-Fluxo-Idempotency-Key`, ex. plugin Paperclip).
    """
    with conn.cursor() as cur:
        cur.execute("SELECT 1 AS ok")
        cur.fetchone()
        cur.execute(
            """
            SELECT to_regclass('public.agent_run_idempotency') IS NOT NULL
              AS agent_run_idempotency_present
            """
        )
        row = cur.fetchone()
    present = bool(row["agent_run_idempotency_present"]) if row else False
    return {
        "status": "ok",
        "postgres": "up",
        "agent_run_idempotency_table": present,
    }


@app.get("/v1/meta/stack")
def stack_info() -> dict[str, str]:
    return {
        "web": "nextjs",
        "api": "fastapi",
        "db": "postgres",
        "cache": "redis",
        "object_storage": "minio",
        "orchestration": "paperclip",
    }

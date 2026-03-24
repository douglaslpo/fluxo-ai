import json
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Body, Depends, HTTPException, Request, status

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.config import settings
from app.db import get_conn
from app.paperclip_client import PaperclipApiError, wakeup_agent
from app.schemas import (
    AgentTaskCreateRequest,
    AgentTaskDispatchRequest,
    AgentTaskDispatchResponse,
    AgentTaskListItemResponse,
    AgentTaskResponse,
    PlaybookPresetResponse,
    PlaybookResponse,
    PlaybookUpsertRequest,
)

router = APIRouter(tags=["agents"])


def _paperclip_agent_id_from_sources(
    *,
    body_value: str | None,
    settings_value: str | None,
    task_payload: dict,
) -> str | None:
    """
    Ordem: body do dispatch > FLUXO_PAPERCLIP_AGENT_ID > payload da tarefa (paperclip.agent_id etc.).
    Permite reenviar dispatch sem body quando o ID foi gravado na criação da tarefa (ex.: UI /agentes).
    """
    for candidate in (body_value, settings_value):
        if candidate is not None and str(candidate).strip():
            return str(candidate).strip()
    if not isinstance(task_payload, dict):
        return None
    nested = task_payload.get("paperclip")
    if isinstance(nested, dict):
        for key in ("agent_id", "paperclip_agent_id", "agentId"):
            v = nested.get(key)
            if v is not None and str(v).strip():
                return str(v).strip()
    top = task_payload.get("paperclip_agent_id")
    if top is not None and str(top).strip():
        return str(top).strip()
    return None


PLAYBOOK_PRESETS: list[dict] = [
    {
        "key": "cashflow-review",
        "name": "Revisao de Fluxo de Caixa",
        "description": "Revisao periodica de entradas/saidas e sinalizacao de risco de caixa.",
        "default_agent_key": "cashflow-supervisor",
        "default_task_type": "cashflow_review",
        "default_micro_area": "fluxo_de_caixa",
        "default_retrieval_query": "projecao de caixa e variacoes",
    },
    {
        "key": "receivables-followup",
        "name": "Acompanhamento de Recebiveis",
        "description": "Monitoramento de recebiveis e priorizacao de cobranca preventiva.",
        "default_agent_key": "receivables-specialist",
        "default_task_type": "receivables_followup",
        "default_micro_area": "contas_a_receber",
        "default_retrieval_query": "inadimplencia e carteira de recebiveis",
    },
    {
        "key": "payables-optimization",
        "name": "Otimizacao de Pagamentos",
        "description": "Planejamento de pagamentos para reduzir risco de caixa e custos financeiros.",
        "default_agent_key": "payables-specialist",
        "default_task_type": "payables_optimization",
        "default_micro_area": "contas_a_pagar",
        "default_retrieval_query": "compromissos e calendario de pagamentos",
    },
    {
        "key": "liquidity-forecast-review",
        "name": "Revisao de Liquidez (caixa + AR/AP)",
        "description": "Cruza posicao de caixa com titulos abertos e vencimentos no horizonte; usar com GET /cash-projection.",
        "default_agent_key": "cashflow-supervisor",
        "default_task_type": "liquidity_forecast_review",
        "default_micro_area": "fluxo_de_caixa",
        "default_retrieval_query": "liquidez projecao contas a pagar receber caixa",
    },
    {
        "key": "bank-reconciliation-assist",
        "name": "Assistencia em Conciliacao Bancaria",
        "description": "Alinha linhas de extrato com lancamentos do livro de caixa (API bank-reconciliation-lines).",
        "default_agent_key": "cashflow-supervisor",
        "default_task_type": "bank_reconciliation_assist",
        "default_micro_area": "conciliacao",
        "default_retrieval_query": "extrato banco conciliacao lancamentos divergentes",
    },
    {
        "key": "cashflow-realized-ai",
        "name": "Caixa realizado com IA (copiloto tesouraria)",
        "description": "Analisa movimentos ja confirmados, resumo financeiro e contexto documental; sugere alertas e proximos passos com revisao humana.",
        "default_agent_key": "treasury-ai-copilot",
        "default_task_type": "cashflow_realized_ai_review",
        "default_micro_area": "fluxo_de_caixa",
        "default_retrieval_query": "movimentos caixa entradas saidas categorias conciliacao",
    },
    {
        "key": "cashflow-projected-ai",
        "name": "Fluxo projetado com IA (copiloto tesouraria)",
        "description": "Cruza projecao de liquidez, titulos e cenarios salvos com politicas internas; destaca riscos e oportunidades no horizonte.",
        "default_agent_key": "treasury-ai-copilot",
        "default_task_type": "cashflow_projected_ai_review",
        "default_micro_area": "fluxo_de_caixa",
        "default_retrieval_query": "projecao liquidez cenarios vencimentos caixa",
    },
    {
        "key": "financial-operations-review",
        "name": "Operacoes financeiras (expert)",
        "description": "Clareza financeira indie: caixa, impostos, P&L e disciplina operacional; alinhado ao skill financial-operations-expert no Paperclip.",
        "default_agent_key": "financial-operations-expert",
        "default_task_type": "financial_operations_review",
        "default_micro_area": "fluxo_de_caixa",
        "default_retrieval_query": "financeiro lucro caixa impostos bookkeeping receita despesa",
    },
]

# Extras fundidos em payload_template ao criar playbook a partir do preset (Paperclip/tools podem ler).
PLAYBOOK_PRESET_PAYLOAD_EXTRAS: dict[str, dict] = {
    "cashflow-review": {
        "domain": "cashflow",
        "moduleFocus": "cashbook",
        "suggestedApis": ["GET /v1/tenants/{tenantId}/financial-summary"],
    },
    "receivables-followup": {
        "domain": "cashflow",
        "moduleFocus": "receivables",
        "suggestedApis": ["GET /v1/tenants/{tenantId}/receivables"],
    },
    "payables-optimization": {
        "domain": "cashflow",
        "moduleFocus": "payables",
        "suggestedApis": ["GET /v1/tenants/{tenantId}/payables"],
    },
    "liquidity-forecast-review": {
        "domain": "cashflow",
        "moduleFocus": "projection",
        "suggestedApis": [
            "GET /v1/tenants/{tenantId}/cash-projection",
            "GET /v1/tenants/{tenantId}/financial-summary",
            "GET /v1/tenants/{tenantId}/forecasts",
            "POST /v1/tenants/{tenantId}/forecasts",
        ],
    },
    "bank-reconciliation-assist": {
        "domain": "cashflow",
        "moduleFocus": "reconciliation",
        "suggestedApis": [
            "GET /v1/tenants/{tenantId}/bank-reconciliation-lines",
            "POST /v1/tenants/{tenantId}/bank-reconciliation-lines",
            "POST /v1/tenants/{tenantId}/bank-reconciliation-lines/import-csv",
            "POST /v1/tenants/{tenantId}/bank-reconciliation-lines/import-ofx",
            "POST /v1/tenants/{tenantId}/bank-reconciliation-lines/match-combo-candidates",
            "POST /v1/tenants/{tenantId}/bank-reconciliation-lines/match-batch",
            "GET /v1/tenants/{tenantId}/bank-reconciliation-lines/{lineId}/match-candidates?date_window_days=0&amount_tolerance=0&label_word_similarity_min=0&require_text_match=false",
            "GET /v1/tenants/{tenantId}/webhook-delivery-failures",
            "POST /v1/platform/webhook-delivery-failures/{failureId}/replay",
            "PATCH /v1/tenants/{tenantId}/bank-reconciliation-lines/{lineId}/match",
            "PATCH /v1/tenants/{tenantId}/bank-reconciliation-lines/{lineId}/dismiss",
            "GET /v1/tenants/{tenantId}/cash-transactions",
        ],
    },
    "cashflow-realized-ai": {
        "domain": "cashflow",
        "moduleFocus": "cashbook",
        "agentPersona": "treasury-ai-copilot",
        "suggestedApis": [
            "GET /v1/tenants/{tenantId}/cash-transactions",
            "GET /v1/tenants/{tenantId}/financial-summary",
            "GET /v1/tenants/{tenantId}/receivables",
            "GET /v1/tenants/{tenantId}/payables",
            "GET /v1/tenants/{tenantId}/bank-reconciliation-lines",
        ],
    },
    "cashflow-projected-ai": {
        "domain": "cashflow",
        "moduleFocus": "projection",
        "agentPersona": "treasury-ai-copilot",
        "suggestedApis": [
            "GET /v1/tenants/{tenantId}/cash-projection",
            "GET /v1/tenants/{tenantId}/financial-summary",
            "GET /v1/tenants/{tenantId}/forecasts",
            "POST /v1/tenants/{tenantId}/forecasts",
            "GET /v1/tenants/{tenantId}/receivables",
            "GET /v1/tenants/{tenantId}/payables",
        ],
    },
    "financial-operations-review": {
        "domain": "finance",
        "moduleFocus": "financial_clarity",
        "agentPersona": "financial-operations-expert",
        "paperclipSkill": ".agents/skills/financial-operations-expert/SKILL.md",
        "suggestedApis": [
            "GET /v1/tenants/{tenantId}/financial-summary",
            "GET /v1/tenants/{tenantId}/cash-transactions",
            "GET /v1/tenants/{tenantId}/cash-projection",
            "GET /v1/tenants/{tenantId}/receivables",
            "GET /v1/tenants/{tenantId}/payables",
        ],
    },
}


@router.post("/v1/agents/tasks", response_model=AgentTaskResponse)
def create_agent_task(
    payload: AgentTaskCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> AgentTaskResponse:
    tenant_id = str(payload.tenant_id)
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="agents:manage",
        conn=conn,
    )
    return _create_task_from_values(
        conn=conn,
        tenant_id=tenant_id,
        current_user_id=str(current_user["id"]),
        agent_key=payload.agent_key,
        task_type=payload.task_type,
        provider_key=payload.provider_key,
        model=payload.model,
        micro_area=payload.micro_area,
        retrieval_query=payload.retrieval_query,
        payload=payload.payload,
    )


def _create_task_from_values(
    *,
    conn,
    tenant_id: str,
    current_user_id: str,
    agent_key: str,
    task_type: str,
    provider_key: str | None,
    model: str | None,
    micro_area: str | None,
    retrieval_query: str | None,
    payload: dict,
) -> AgentTaskResponse:
    retrieval_context: list[dict] = []
    if retrieval_query:
        sql = """
            SELECT c.id AS chunk_id, c.document_id, d.file_name, d.micro_area, c.chunk_index, c.content
            FROM document_chunks c
            JOIN documents d ON d.id = c.document_id
            WHERE c.tenant_id = %s
              AND c.content ILIKE %s
        """
        params: list = [tenant_id, f"%{retrieval_query}%"]
        if micro_area:
            sql += " AND d.micro_area = %s"
            params.append(micro_area)
        sql += " ORDER BY c.created_at DESC LIMIT 5"
        with conn.cursor() as cur:
            cur.execute(sql, tuple(params))
            rows = cur.fetchall()
        retrieval_context = [
            {
                "chunkId": str(row["chunk_id"]),
                "documentId": str(row["document_id"]),
                "fileName": row["file_name"],
                "microArea": row["micro_area"],
                "chunkIndex": row["chunk_index"],
                "content": row["content"],
            }
            for row in rows
        ]

    selected_provider_key = provider_key
    selected_model = model
    if not selected_provider_key or not selected_model:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT provider_key, model
                FROM llm_providers
                WHERE tenant_id = %s AND is_active = TRUE
                ORDER BY priority ASC, created_at DESC
                LIMIT 1
                """,
                (tenant_id,),
            )
            provider = cur.fetchone()
        if provider:
            selected_provider_key = selected_provider_key or provider["provider_key"]
            selected_model = selected_model or provider["model"]

    merged_payload = {
        **payload,
        "retrievalContext": retrieval_context,
        "microArea": micro_area,
        "provider": {"providerKey": selected_provider_key, "model": selected_model},
    }
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO agent_tasks (tenant_id, agent_key, task_type, payload, requested_by_user_id)
            VALUES (%s, %s, %s, %s::jsonb, %s)
            RETURNING id, tenant_id, agent_key, task_type, payload, requested_by_user_id, status, created_at
            """,
            (
                tenant_id,
                agent_key,
                task_type,
                json.dumps(merged_payload),
                current_user_id,
            ),
        )
        task = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=current_user_id,
            action="agent_task.created",
            resource_type="agent_task",
            resource_id=str(task["id"]),
            details={
                "agent_key": agent_key,
                "task_type": task_type,
                "retrieval_context_size": len(retrieval_context),
                "provider_key": selected_provider_key,
                "model": selected_model,
            },
        )
    conn.commit()
    return AgentTaskResponse(**task)


@router.get("/v1/tenants/{tenant_id}/agents/tasks", response_model=list[AgentTaskListItemResponse])
def list_agent_tasks(
    tenant_id: str,
    status_filter: str | None = None,
    limit: int = 100,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[AgentTaskListItemResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="agents:manage",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 300)

    query = """
        SELECT
          t.id,
          t.tenant_id,
          t.agent_key,
          t.task_type,
          t.status,
          t.created_at,
          COUNT(r.id)::int AS total_runs,
          COALESCE(SUM(r.cost_usd), 0)::numeric AS total_cost_usd
        FROM agent_tasks t
        LEFT JOIN agent_runs r ON r.agent_task_id = t.id
        WHERE t.tenant_id = %s
    """
    params: list = [tenant_id]
    if status_filter:
        query += " AND t.status = %s"
        params.append(status_filter)
    query += """
        GROUP BY t.id
        ORDER BY t.created_at DESC
        LIMIT %s
    """
    params.append(safe_limit)

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        rows = cur.fetchall()
    rate = Decimal(str(settings.brl_exchange_rate))
    for row in rows:
        row["total_cost_brl"] = Decimal(str(row["total_cost_usd"] or 0)) * rate
        row["currency"] = "BRL"
    return [AgentTaskListItemResponse(**row) for row in rows]


def _resolve_dispatch_correlation_id(*, request: Request, body_value: str | None) -> str:
    """Header X-Fluxo-Correlation-Id > body correlationId > UUID novo (max 128 chars)."""
    h = request.headers.get("X-Fluxo-Correlation-Id") or request.headers.get("x-fluxo-correlation-id")
    raw: str | None = None
    if h and str(h).strip():
        raw = str(h).strip()
    elif body_value and str(body_value).strip():
        raw = str(body_value).strip()
    else:
        raw = str(uuid.uuid4())
    return raw[:128]


@router.post("/v1/agents/tasks/{task_id}/dispatch", response_model=AgentTaskDispatchResponse)
def dispatch_agent_task_to_paperclip(
    task_id: str,
    request: Request,
    payload: AgentTaskDispatchRequest = Body(default_factory=AgentTaskDispatchRequest),
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> AgentTaskDispatchResponse:
    """
    Dispara a tarefa no Paperclip via POST /api/agents/:id/wakeup.
    Em modo local_trusted o Bearer é opcional; em produção use FLUXO_PAPERCLIP_AGENT_JWT ou API key do agente.
    """
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, agent_key, task_type, payload, status, requested_by_user_id, created_at
            FROM agent_tasks
            WHERE id = %s
            """,
            (task_id,),
        )
        row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent task nao encontrada")

    tenant_id = str(row["tenant_id"])
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="agents:manage",
        conn=conn,
    )

    task_payload = row["payload"] if isinstance(row["payload"], dict) else {}
    paperclip_agent_id = _paperclip_agent_id_from_sources(
        body_value=payload.paperclip_agent_id,
        settings_value=settings.paperclip_agent_id,
        task_payload=task_payload,
    )
    if not paperclip_agent_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "paperclip_agent_id ausente: defina FLUXO_PAPERCLIP_AGENT_ID na API, "
                "envie paperclip_agent_id no body do dispatch, "
                "ou inclua paperclip.agent_id no payload da tarefa"
            ),
        )
    correlation_id = _resolve_dispatch_correlation_id(request=request, body_value=payload.correlation_id)
    wakeup_body: dict = {
        "source": payload.source or "automation",
        "triggerDetail": payload.trigger_detail or "callback",
        "reason": payload.reason or "Fluxo AI — disparo de tarefa para Paperclip",
        "payload": {
            "fluxoAi": {
                "tenantId": tenant_id,
                "taskId": str(row["id"]),
                "agentKey": row["agent_key"],
                "taskType": row["task_type"],
                "taskPayload": task_payload,
                "correlationId": correlation_id,
            }
        },
        "idempotencyKey": payload.idempotency_key or str(row["id"]),
    }
    if payload.force_fresh_session is not None:
        wakeup_body["forceFreshSession"] = payload.force_fresh_session

    try:
        http_status, pc_body = wakeup_agent(
            settings.paperclip_api_base_url,
            paperclip_agent_id,
            wakeup_body,
            bearer_token=settings.paperclip_agent_jwt,
            extra_headers={"X-Fluxo-Correlation-Id": correlation_id},
        )
    except PaperclipApiError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "message": str(e),
                "paperclip_status": e.status,
                "paperclip_body": (e.body[:2000] if e.body else None),
            },
        ) from e

    if http_status not in (200, 201, 202):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"message": f"Paperclip retornou HTTP {http_status}", "paperclip_response": pc_body},
        )

    new_status = row["status"]
    if isinstance(pc_body, dict) and pc_body.get("status") == "skipped":
        new_status = "queued"
    else:
        new_status = "running"

    dispatch_meta = {
        "lastPaperclipHttpStatus": http_status,
        "lastPaperclipAgentId": paperclip_agent_id,
        "lastWakeupAt": datetime.now(timezone.utc).isoformat(),
        "correlationId": correlation_id,
    }
    if isinstance(pc_body, dict):
        if "id" in pc_body:
            dispatch_meta["lastHeartbeatRunId"] = pc_body.get("id")
        if "status" in pc_body:
            dispatch_meta["lastPaperclipRunStatus"] = pc_body.get("status")
    merged = {**task_payload, "paperclipDispatch": dispatch_meta}

    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE agent_tasks
            SET status = %s, payload = %s::jsonb
            WHERE id = %s
            RETURNING id, tenant_id, agent_key, task_type, payload, requested_by_user_id, status, created_at
            """,
            (new_status, json.dumps(merged), task_id),
        )
        updated = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="agent_task.dispatched_paperclip",
            resource_type="agent_task",
            resource_id=task_id,
            details={
                "paperclip_agent_id": paperclip_agent_id,
                "paperclip_http_status": http_status,
                "paperclip_summary": dispatch_meta,
                "correlation_id": correlation_id,
            },
        )
    conn.commit()

    return AgentTaskDispatchResponse(
        task_id=updated["id"],
        tenant_id=updated["tenant_id"],
        task_status=updated["status"],
        paperclip_agent_id=paperclip_agent_id,
        paperclip_http_status=http_status,
        paperclip_response=pc_body if isinstance(pc_body, (dict, list, str)) else None,
        correlation_id=correlation_id,
    )


@router.put("/v1/tenants/{tenant_id}/playbooks", response_model=PlaybookResponse)
def upsert_playbook(
    tenant_id: str,
    payload: PlaybookUpsertRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> PlaybookResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="playbooks:manage",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO tenant_playbooks (
              tenant_id, name, sector, market_segment, agent_key, task_type, micro_area, retrieval_query,
              provider_key, model, payload_template, is_active
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s)
            RETURNING id, tenant_id, name, sector, market_segment, agent_key, task_type, micro_area, retrieval_query,
                      provider_key, model, payload_template, is_active, created_at, updated_at
            """,
            (
                tenant_id,
                payload.name,
                payload.sector,
                payload.market_segment,
                payload.agent_key,
                payload.task_type,
                payload.micro_area,
                payload.retrieval_query,
                payload.provider_key,
                payload.model,
                json.dumps(payload.payload_template),
                payload.is_active,
            ),
        )
        row = cur.fetchone()
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="playbook.upserted",
            resource_type="playbook",
            resource_id=str(row["id"]),
            details={"name": payload.name, "sector": payload.sector, "market_segment": payload.market_segment},
        )
    conn.commit()
    return PlaybookResponse(**row)


@router.get("/v1/tenants/{tenant_id}/playbooks", response_model=list[PlaybookResponse])
def list_playbooks(
    tenant_id: str,
    only_active: bool = True,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[PlaybookResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="playbooks:use",
        conn=conn,
    )
    query = """
        SELECT id, tenant_id, name, sector, market_segment, agent_key, task_type, micro_area, retrieval_query,
               provider_key, model, payload_template, is_active, created_at, updated_at
        FROM tenant_playbooks
        WHERE tenant_id = %s
    """
    params: list = [tenant_id]
    if only_active:
        query += " AND is_active = TRUE"
    query += " ORDER BY updated_at DESC"

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        rows = cur.fetchall()
    return [PlaybookResponse(**row) for row in rows]


@router.post("/v1/tenants/{tenant_id}/playbooks/{playbook_id}/run", response_model=AgentTaskResponse)
def run_playbook(
    tenant_id: str,
    playbook_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> AgentTaskResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="playbooks:use",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, name, sector, market_segment, agent_key, task_type, micro_area, retrieval_query, provider_key, model, payload_template
            FROM tenant_playbooks
            WHERE tenant_id = %s AND id = %s AND is_active = TRUE
            """,
            (tenant_id, playbook_id),
        )
        playbook = cur.fetchone()
    if not playbook:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playbook ativo nao encontrado")

    payload_template = playbook["payload_template"] or {}
    if not isinstance(payload_template, dict):
        payload_template = {}
    playbook_preset_key = payload_template.get("playbookPresetKey") or payload_template.get("presetKey")

    task = _create_task_from_values(
        conn=conn,
        tenant_id=tenant_id,
        current_user_id=str(current_user["id"]),
        agent_key=playbook["agent_key"],
        task_type=playbook["task_type"],
        provider_key=playbook["provider_key"],
        model=playbook["model"],
        micro_area=playbook["micro_area"],
        retrieval_query=playbook["retrieval_query"],
        payload={
            **payload_template,
            "playbookPresetKey": playbook_preset_key,
            "playbook": {
                "id": str(playbook["id"]),
                "name": playbook["name"],
                "sector": playbook["sector"],
                "marketSegment": playbook["market_segment"],
                "presetKey": playbook_preset_key,
            },
        },
    )
    return task


@router.patch("/v1/tenants/{tenant_id}/playbooks/{playbook_id}", response_model=PlaybookResponse)
def update_playbook(
    tenant_id: str,
    playbook_id: str,
    payload: PlaybookUpsertRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> PlaybookResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="playbooks:manage",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE tenant_playbooks
            SET name = %s,
                sector = %s,
                market_segment = %s,
                agent_key = %s,
                task_type = %s,
                micro_area = %s,
                retrieval_query = %s,
                provider_key = %s,
                model = %s,
                payload_template = %s::jsonb,
                is_active = %s,
                updated_at = NOW()
            WHERE tenant_id = %s AND id = %s
            RETURNING id, tenant_id, name, sector, market_segment, agent_key, task_type, micro_area, retrieval_query,
                      provider_key, model, payload_template, is_active, created_at, updated_at
            """,
            (
                payload.name,
                payload.sector,
                payload.market_segment,
                payload.agent_key,
                payload.task_type,
                payload.micro_area,
                payload.retrieval_query,
                payload.provider_key,
                payload.model,
                json.dumps(payload.payload_template),
                payload.is_active,
                tenant_id,
                playbook_id,
            ),
        )
        row = cur.fetchone()
    if not row:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playbook nao encontrado")
    write_audit_log(
        conn,
        tenant_id=tenant_id,
        actor_user_id=str(current_user["id"]),
        action="playbook.updated",
        resource_type="playbook",
        resource_id=playbook_id,
        details={"name": payload.name, "is_active": payload.is_active},
    )
    conn.commit()
    return PlaybookResponse(**row)


@router.get("/v1/playbook-presets", response_model=list[PlaybookPresetResponse])
def list_playbook_presets() -> list[PlaybookPresetResponse]:
    return [PlaybookPresetResponse(**preset) for preset in PLAYBOOK_PRESETS]


@router.post("/v1/tenants/{tenant_id}/playbooks/from-preset/{preset_key}", response_model=PlaybookResponse)
def create_playbook_from_preset(
    tenant_id: str,
    preset_key: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> PlaybookResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="playbooks:manage",
        conn=conn,
    )
    preset = next((item for item in PLAYBOOK_PRESETS if item["key"] == preset_key), None)
    if not preset:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Preset nao encontrado")

    # Backward-compat: manter presetKey enquanto padronizamos playbookPresetKey no executor.
    base_template = {
        "presetKey": preset["key"],
        "playbookPresetKey": preset["key"],
        "genericMode": True,
    }
    extras = PLAYBOOK_PRESET_PAYLOAD_EXTRAS.get(preset["key"], {})
    merged_template = {**base_template, **extras}

    payload = PlaybookUpsertRequest(
        name=preset["name"],
        sector=None,
        market_segment=None,
        agent_key=preset["default_agent_key"],
        task_type=preset["default_task_type"],
        micro_area=preset["default_micro_area"],
        retrieval_query=preset["default_retrieval_query"],
        payload_template=merged_template,
        is_active=True,
    )
    return upsert_playbook(tenant_id=tenant_id, payload=payload, current_user=current_user, conn=conn)

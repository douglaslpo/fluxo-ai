from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class LoginResponse(BaseModel):
    access_token: str
    user_id: UUID
    expires_at: datetime


class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=200)


class RegisterResponse(BaseModel):
    status: str = "pending"
    message: str


class BootstrapPlatformRequest(BaseModel):
    """Só permitido quando não existe nenhum utilizador (primeira instalação)."""

    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=200)


class RegistrationRequestListItem(BaseModel):
    id: UUID
    email: str
    full_name: str
    status: str
    created_at: datetime
    rejection_reason: str | None


class RegistrationRejectRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class RegistrationApproveResponse(BaseModel):
    user_id: UUID
    status: str = "approved"


class TenantCreateRequest(BaseModel):
    slug: str = Field(min_length=3, max_length=64)
    name: str = Field(min_length=2, max_length=120)


class TenantResponse(BaseModel):
    id: UUID
    slug: str
    name: str
    created_at: datetime


class MembershipResponse(BaseModel):
    tenant_id: UUID
    user_id: UUID
    role: str


class MembershipUpsertRequest(BaseModel):
    user_email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    role: str = Field(pattern="^(owner|manager|analyst|support)$")


class MembershipListItemResponse(BaseModel):
    """Membership com dados do utilizador (listagens admin)."""

    tenant_id: UUID
    user_id: UUID
    role: str
    email: str
    full_name: str


class PlatformTenantCreateRequest(BaseModel):
    """Criação de empresa pelo admin da plataforma com owner inicial."""

    slug: str = Field(min_length=3, max_length=64)
    name: str = Field(min_length=2, max_length=120)
    owner_email: EmailStr
    owner_full_name: str = Field(min_length=2, max_length=120)


class CashTransactionCreateRequest(BaseModel):
    type: str = Field(pattern="^(inflow|outflow)$")
    amount: Decimal = Field(gt=0)
    category: str = Field(min_length=2, max_length=80)
    occurred_at: datetime
    description: str | None = Field(default=None, max_length=300)


class CashTransactionResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    type: str
    amount: Decimal
    category: str
    occurred_at: datetime
    description: str | None
    created_at: datetime


class TicketCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=5, max_length=2000)
    priority: str = Field(pattern="^(low|normal|high|urgent)$")


class TicketUpdateRequest(BaseModel):
    status: str = Field(pattern="^(open|in_progress|closed)$")


class TicketResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    created_by_user_id: UUID
    title: str
    description: str
    status: str
    priority: str
    assigned_admin_user_id: UUID | None
    created_at: datetime
    updated_at: datetime


class DocumentCreateRequest(BaseModel):
    micro_area: str = Field(min_length=2, max_length=80)
    file_name: str = Field(min_length=3, max_length=180)
    storage_key: str = Field(min_length=3, max_length=300)


class DocumentResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    created_by_user_id: UUID
    micro_area: str
    file_name: str
    storage_key: str
    status: str
    created_at: datetime


class IngestionJobResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    document_id: UUID
    status: str
    error_message: str | None
    created_at: datetime
    updated_at: datetime


class DocumentChunkResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    document_id: UUID
    chunk_index: int
    content: str
    created_at: datetime


class EmbeddingMetadataResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    document_id: UUID
    chunk_id: UUID
    provider: str
    model: str
    dimensions: int
    created_at: datetime


class AuditLogResponse(BaseModel):
    id: UUID
    tenant_id: UUID | None
    actor_user_id: UUID | None
    action: str
    resource_type: str
    resource_id: str
    details: dict
    created_at: datetime


class RetrievalChunkResponse(BaseModel):
    chunk_id: UUID
    document_id: UUID
    file_name: str
    micro_area: str
    chunk_index: int
    content: str


class FinancialSummaryResponse(BaseModel):
    tenant_id: UUID
    from_date: datetime | None
    to_date: datetime | None
    inflow_total: Decimal
    outflow_total: Decimal
    net_balance: Decimal
    transactions_count: int


class CashProjectionResponse(BaseModel):
    """
    Agregado M2+M3+M4 para visao de liquidez (Fase C — leitura derivada; persistencia em `cash_forecasts`).
    `indicative_net_with_horizon` e uma heuristica: saldo historico do caixa + AR a vencer no periodo - AP a vencer.
    """

    tenant_id: UUID
    as_of: datetime
    horizon_days: int
    cashbook_inflow_total: Decimal
    cashbook_outflow_total: Decimal
    cashbook_net_balance: Decimal
    cashbook_transactions_count: int
    open_receivables_total: Decimal
    open_receivables_count: int
    open_payables_total: Decimal
    open_payables_count: int
    receivables_due_within_horizon: Decimal
    payables_due_within_horizon: Decimal
    indicative_net_with_horizon: Decimal


class CashForecastCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    horizon_days: int = Field(default=30, ge=1, le=366)
    notes: str | None = Field(default=None, max_length=500)


class CashForecastSummaryResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    title: str
    horizon_days: int
    notes: str | None
    created_at: datetime


class CashForecastDetailResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    created_by_user_id: UUID
    title: str
    horizon_days: int
    notes: str | None
    snapshot: dict
    created_at: datetime


class AgentTaskCreateRequest(BaseModel):
    tenant_id: UUID
    agent_key: str = Field(min_length=3, max_length=120)
    task_type: str = Field(min_length=3, max_length=120)
    provider_key: str | None = Field(default=None, max_length=60)
    model: str | None = Field(default=None, max_length=100)
    micro_area: str | None = Field(default=None, max_length=80)
    retrieval_query: str | None = Field(default=None, max_length=200)
    payload: dict = Field(default_factory=dict)


class AgentTaskResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    agent_key: str
    task_type: str
    payload: dict
    requested_by_user_id: UUID | None
    status: str
    created_at: datetime


class AgentTaskDispatchRequest(BaseModel):
    """Corpo opcional para disparar wakeup no Paperclip (POST /api/agents/:id/wakeup)."""

    paperclip_agent_id: str | None = Field(
        default=None,
        min_length=8,
        max_length=80,
        description="Sobrescreve FLUXO_PAPERCLIP_AGENT_ID.",
    )
    source: str | None = Field(
        default=None,
        pattern="^(timer|assignment|on_demand|automation)$",
        description="Campo source do wakeup; default automation.",
    )
    trigger_detail: str | None = Field(
        default=None,
        alias="triggerDetail",
        pattern="^(manual|ping|callback|system)$",
        description="Campo triggerDetail do wakeup; default callback.",
    )
    reason: str | None = Field(default=None, max_length=500)
    idempotency_key: str | None = Field(default=None, alias="idempotencyKey", max_length=200)
    force_fresh_session: bool | None = Field(default=None, alias="forceFreshSession")
    correlation_id: str | None = Field(
        default=None,
        alias="correlationId",
        max_length=128,
        description="Rastreio dispatch→callback; se omitido, usa header X-Fluxo-Correlation-Id ou UUID gerado.",
    )

    model_config = {"populate_by_name": True}


class AgentTaskDispatchResponse(BaseModel):
    task_id: UUID
    tenant_id: UUID
    task_status: str
    paperclip_agent_id: str
    paperclip_http_status: int
    paperclip_response: dict | list | str | None = None
    correlation_id: str = Field(
        description="Mesmo valor enviado no wakeup (payload.fluxoAi.correlationId) e recomendado no callback.",
    )


class AgentRunCallbackRequest(BaseModel):
    agent_task_id: UUID
    status: str = Field(pattern="^(running|completed|failed)$")
    output: dict = Field(default_factory=dict)
    cost_usd: Decimal = Field(default=Decimal("0"), ge=0)


class AgentRunResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    agent_task_id: UUID
    status: str
    output: dict
    cost_usd: Decimal
    cost_brl: Decimal
    currency: str
    created_at: datetime


class AgentTaskListItemResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    agent_key: str
    task_type: str
    status: str
    created_at: datetime
    total_runs: int
    total_cost_usd: Decimal
    total_cost_brl: Decimal
    currency: str


class LlmProviderUpsertRequest(BaseModel):
    provider_key: str = Field(min_length=2, max_length=60)
    model: str = Field(min_length=2, max_length=100)
    is_active: bool = True
    priority: int = Field(default=100, ge=1, le=1000)
    config: dict = Field(default_factory=dict)


class LlmProviderResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    provider_key: str
    model: str
    is_active: bool
    priority: int
    config: dict
    created_at: datetime


class AgentCostSummaryResponse(BaseModel):
    tenant_id: UUID
    from_date: datetime | None
    to_date: datetime | None
    runs_count: int
    total_cost_usd: Decimal
    avg_cost_usd: Decimal
    total_cost_brl: Decimal
    avg_cost_brl: Decimal
    currency: str
    by_status: dict


class TenantOpsSummaryResponse(BaseModel):
    tenant_id: UUID
    open_tickets: int
    in_progress_tickets: int
    running_tasks: int
    queued_tasks: int
    active_playbooks: int
    recent_runs_24h: int
    recent_cost_24h_usd: Decimal
    recent_cost_24h_brl: Decimal
    currency: str


class PlaybookUpsertRequest(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    sector: str | None = Field(default=None, max_length=120)
    market_segment: str | None = Field(default=None, max_length=120)
    agent_key: str = Field(min_length=3, max_length=120)
    task_type: str = Field(min_length=3, max_length=120)
    micro_area: str | None = Field(default=None, max_length=80)
    retrieval_query: str | None = Field(default=None, max_length=200)
    provider_key: str | None = Field(default=None, max_length=60)
    model: str | None = Field(default=None, max_length=100)
    payload_template: dict = Field(default_factory=dict)
    is_active: bool = True


class PlaybookResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    name: str
    sector: str | None
    market_segment: str | None
    agent_key: str
    task_type: str
    micro_area: str | None
    retrieval_query: str | None
    provider_key: str | None
    model: str | None
    payload_template: dict
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PlaybookPresetResponse(BaseModel):
    key: str
    name: str
    description: str
    default_agent_key: str
    default_task_type: str
    default_micro_area: str | None
    default_retrieval_query: str | None


# --- Contas a receber (M3) / a pagar (M4) ---


class ReceivableCreateRequest(BaseModel):
    counterparty_name: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=500)
    amount: Decimal = Field(gt=0)
    due_at: datetime
    document_id: UUID | None = None


class ReceivablePatchRequest(BaseModel):
    status: str = Field(pattern="^(settled|cancelled)$")
    cash_transaction_id: UUID | None = None


class ReceivableResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    counterparty_name: str
    description: str | None
    amount: Decimal
    due_at: datetime
    status: str
    document_id: UUID | None
    cash_transaction_id: UUID | None
    created_at: datetime
    updated_at: datetime


class PayableCreateRequest(BaseModel):
    vendor_name: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=500)
    amount: Decimal = Field(gt=0)
    due_at: datetime
    document_id: UUID | None = None


class PayablePatchRequest(BaseModel):
    status: str = Field(pattern="^(paid|cancelled)$")
    cash_transaction_id: UUID | None = None


class PayableResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    vendor_name: str
    description: str | None
    amount: Decimal
    due_at: datetime
    status: str
    document_id: UUID | None
    cash_transaction_id: UUID | None
    created_at: datetime
    updated_at: datetime


# --- Conciliação bancária (linhas de extrato) ---


class BankReconciliationLineCreateRequest(BaseModel):
    """Valor positivo = crédito na conta; negativo = débito (compatível com inflow/outflow do caixa)."""

    label: str = Field(min_length=2, max_length=200)
    amount: Decimal
    posted_at: datetime
    external_id: str | None = Field(default=None, max_length=120)

    @field_validator("amount")
    @classmethod
    def amount_nonzero(cls, v: Decimal) -> Decimal:
        if v == 0:
            raise ValueError("amount nao pode ser zero")
        return v


class BankReconciliationLineMatchRequest(BaseModel):
    cash_transaction_id: UUID
    amount_tolerance: Decimal | None = Field(
        default=None,
        ge=0,
        le=10,
        description="Diferenca maxima em R$ entre valor do extrato e do lancamento (ex. arredondamento)",
    )


class BankReconciliationLineResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    label: str
    amount: Decimal
    posted_at: datetime
    external_id: str | None
    status: str
    cash_transaction_id: UUID | None
    created_at: datetime
    updated_at: datetime


class BankReconciliationImportResponse(BaseModel):
    created: int
    parse_errors: list[str] = Field(
        default_factory=list,
        description="Erros por linha do arquivo (indice de linha no CSV).",
    )


class CashMatchCandidateResponse(BaseModel):
    id: UUID
    type: str
    amount: Decimal
    category: str
    occurred_at: datetime


class BankReconciliationComboMatchRequest(BaseModel):
    line_ids: list[UUID] = Field(min_length=2, max_length=25)
    date_window_days: int = Field(0, ge=0, le=14)
    amount_tolerance: Decimal = Field(Decimal("0"), ge=0, le=10)
    require_text_match: bool = False
    label_word_similarity_min: float = Field(0, ge=0, le=1)
    limit: int = Field(25, ge=1, le=100)


class BankReconciliationComboMatchResponse(BaseModel):
    combined_amount: Decimal
    line_count: int
    line_ids: list[UUID]
    reference_posted_at: datetime
    candidates: list[CashMatchCandidateResponse]


class BankReconciliationBatchMatchRequest(BaseModel):
    """Concilia N linhas pendentes ao mesmo lancamento de caixa em uma unica transacao."""

    line_ids: list[UUID] = Field(min_length=2, max_length=25)
    cash_transaction_id: UUID
    amount_tolerance: Decimal | None = Field(
        default=None,
        ge=0,
        le=10,
        description="Soma das linhas deve casar com o lancamento dentro desta tolerancia",
    )


class WebhookReplayRequest(BaseModel):
    """Sobrescreve URL do envio; senao usa FLUXO_WEBHOOK_REPLAY_URL na API."""

    webhook_url: str | None = Field(default=None, max_length=512)


class WebhookReplayResponse(BaseModel):
    ok: bool
    message: str


class WebhookDeliveryFailureResponse(BaseModel):
    id: UUID
    created_at: datetime
    outbox_id: UUID
    tenant_id: UUID
    event_type: str
    resource_type: str
    resource_id: str
    attempts: int
    last_error: str
    dlq_error: str | None = None
    primary_webhook_host: str | None = None
    event_snapshot: dict = Field(default_factory=dict)

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Fluxo AI API"
    env: str = "development"
    postgres_dsn: str = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
    redis_url: str = "redis://localhost:6379/0"
    minio_endpoint: str = "localhost:9000"
    session_ttl_hours: int = 24
    brl_exchange_rate: float = 5.00
    paperclip_api_base_url: str = "http://127.0.0.1:3100/api"
    paperclip_agent_jwt: str | None = None
    paperclip_agent_id: str | None = Field(
        default=None,
        description="ID do agente no Paperclip (UUID) para POST /agents/:id/wakeup quando o dispatch não enviar outro.",
    )
    paperclip_callback_api_key: str | None = Field(
        default=None,
        description=(
            "Segredo compartilhado para POST /v1/agents/tasks/{id}/runs sem sessão de usuário "
            "(header X-Fluxo-Callback-Key ou Bearer)."
        ),
    )
    paperclip_callback_hmac_secret: str | None = Field(
        default=None,
        description=(
            "Segredo para HMAC opcional: se o cliente enviar X-Fluxo-Timestamp e "
            "X-Fluxo-Signature (hex SHA256-HMAC sobre f'{ts}.' + body bruto), valida. "
            "Com FLUXO_PAPERCLIP_CALLBACK_API_KEY definida, exige API key e HMAC juntos nesse caso."
        ),
    )
    webhook_replay_url: str | None = Field(
        default=None,
        description="URL default para POST /v1/platform/webhook-delivery-failures/{id}/replay (admin).",
    )
    webhook_replay_bearer: str | None = Field(
        default=None,
        description="Bearer opcional no replay de webhook pela API.",
    )
    webhook_replay_hmac_secret: str | None = Field(
        default=None,
        description="Segredo HMAC (mesmo formato do worker) no replay pela API.",
    )

    model_config = SettingsConfigDict(env_prefix="FLUXO_", env_file=".env")


settings = Settings()

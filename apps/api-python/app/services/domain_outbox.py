"""
Outbox de eventos de dominio (Fase D). Enfileira na mesma transacao da API; worker marca processed_at.

Se a tabela `domain_outbox` nao existir (migracao 005 nao aplicada), ignora silenciosamente
para nao bloquear fluxos em ambientes antigos — producao deve aplicar a migracao.
"""

import json

from psycopg.errors import UndefinedTable


def enqueue_domain_event(
    conn,
    *,
    tenant_id: str,
    event_type: str,
    resource_type: str,
    resource_id: str,
    payload: dict | None = None,
) -> None:
    body = payload or {}
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO domain_outbox (tenant_id, event_type, resource_type, resource_id, payload)
                VALUES (%s, %s, %s, %s, %s::jsonb)
                ON CONFLICT (tenant_id, event_type, resource_id) DO NOTHING
                """,
                (tenant_id, event_type, resource_type, resource_id, json.dumps(body)),
            )
    except UndefinedTable:
        return

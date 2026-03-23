"""Persistencia opcional de falhas de entrega de webhook (apos retries e DLQ)."""

from __future__ import annotations

import os
from typing import Any
from urllib.parse import urlparse

import psycopg
from psycopg.errors import UndefinedTable
from psycopg.types.json import Json

from worker.domain_outbox_payload import build_domain_outbox_body


def _primary_host(url: str) -> str:
    try:
        return urlparse(url).netloc or "unknown"
    except Exception:  # noqa: BLE001
        return "unknown"


def persist_webhook_delivery_failure(
    row: dict[str, Any],
    *,
    attempts: int,
    last_error: str,
    dlq_error: str | None,
    primary_webhook_url: str,
) -> None:
    """
    Grava em webhook_delivery_failures se a tabela existir (migracao 007).
    Desligar: FLUXO_DOMAIN_OUTBOX_WEBHOOK_PERSIST_FAILURES=0
    """
    raw = os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_PERSIST_FAILURES", "1").strip().lower()
    if raw in ("0", "false", "no", "off"):
        return

    dsn = os.getenv("FLUXO_POSTGRES_DSN", "").strip()
    if not dsn:
        return

    snapshot = build_domain_outbox_body(row)
    try:
        with psycopg.connect(dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO webhook_delivery_failures (
                        outbox_id, tenant_id, event_type, resource_type, resource_id,
                        attempts, last_error, dlq_error, primary_webhook_host, event_snapshot
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb)
                    """,
                    (
                        row["id"],
                        row["tenant_id"],
                        row["event_type"],
                        row["resource_type"],
                        row["resource_id"],
                        attempts,
                        last_error[:4000],
                        (dlq_error[:4000] if dlq_error else None),
                        _primary_host(primary_webhook_url),
                        Json(snapshot),
                    ),
                )
            conn.commit()
    except UndefinedTable:
        print("[domain_outbox] tabela webhook_delivery_failures ausente (migracao 007).")
    except Exception as exc:  # noqa: BLE001
        print(f"[domain_outbox] falha ao persistir webhook_delivery_failures: {exc}")

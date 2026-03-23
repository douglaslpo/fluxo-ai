"""JSON canônico para Pub/Sub, Stream e webhooks após processar domain_outbox."""

from __future__ import annotations

import json
from typing import Any


def build_domain_outbox_body(row: dict[str, Any]) -> dict[str, Any]:
    raw_payload = row.get("payload")
    if isinstance(raw_payload, dict):
        payload_obj: dict[str, Any] = raw_payload
    else:
        payload_obj = {}
    return {
        "outbox_id": str(row["id"]),
        "tenant_id": str(row["tenant_id"]),
        "event_type": row["event_type"],
        "resource_type": row["resource_type"],
        "resource_id": row["resource_id"],
        "payload": payload_obj,
    }


def serialize_domain_outbox_body(row: dict[str, Any]) -> str:
    return json.dumps(build_domain_outbox_body(row), default=str)

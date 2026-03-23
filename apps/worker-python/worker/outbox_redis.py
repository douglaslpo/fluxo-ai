"""
Publicação opcional de eventos do domain_outbox no Redis (Pub/Sub + Stream).

Variáveis:
- FLUXO_REDIS_URL — se vazia, não publica (comportamento atual só Postgres).
- FLUXO_REDIS_PUBSUB_CHANNEL — default `fluxo.domain.outbox`.
- FLUXO_REDIS_STREAM_KEY — se definida (ex. `fluxo.domain.outbox.stream`), também faz `XADD`
  com campo `payload` (JSON string); consumidores podem usar `XREADGROUP`.
"""

from __future__ import annotations

import os
from typing import Any

from worker.domain_outbox_payload import serialize_domain_outbox_body

_redis_client: Any = None


def publish_domain_outbox_event(row: dict[str, Any]) -> None:
    """Após commit no Postgres; falha de Redis não reverte o outbox."""
    global _redis_client
    url = os.getenv("FLUXO_REDIS_URL", "").strip()
    if not url:
        return

    try:
        import redis
    except ImportError:
        print("[domain_outbox] pacote 'redis' ausente: pip install redis")
        return

    if _redis_client is None:
        _redis_client = redis.from_url(url, decode_responses=True)

    channel = os.getenv("FLUXO_REDIS_PUBSUB_CHANNEL", "fluxo.domain.outbox")
    payload_str = serialize_domain_outbox_body(row)
    try:
        _redis_client.publish(channel, payload_str)
    except Exception as exc:  # noqa: BLE001
        print(f"[domain_outbox] Redis PUBLISH falhou (evento já marcado processado): {exc}")

    stream_key = os.getenv("FLUXO_REDIS_STREAM_KEY", "").strip()
    if stream_key:
        try:
            _redis_client.xadd(stream_key, {"payload": payload_str})
        except Exception as exc:  # noqa: BLE001
            print(f"[domain_outbox] Redis XADD falhou (evento já marcado processado): {exc}")

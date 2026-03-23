"""
Entrega opcional via HTTP POST após marcar domain_outbox como processado.

Variáveis:
- FLUXO_DOMAIN_OUTBOX_WEBHOOK_URL — se definida, envia JSON (mesmo formato do Redis).
- FLUXO_DOMAIN_OUTBOX_WEBHOOK_BEARER — opcional; header Authorization: Bearer …
- FLUXO_DOMAIN_OUTBOX_WEBHOOK_SECRET — opcional; HMAC-SHA256 do corpo UTF-8 em
  X-Fluxo-Signature: sha256=<hex> (verificação no receptor).
- FLUXO_DOMAIN_OUTBOX_WEBHOOK_INCLUDE_PREFIXES — opcional; lista separada por vírgula;
  só envia se event_type começar com algum prefixo (ex.: cashflow.bank_line,cashflow.bank_lines).
  Se vazio, envia todos os tipos.
- FLUXO_DOMAIN_OUTBOX_WEBHOOK_MAX_ATTEMPTS — tentativas ao endpoint principal (default 3, mínimo 1).
- FLUXO_DOMAIN_OUTBOX_WEBHOOK_RETRY_BACKOFF_SEC — espera base entre tentativas (default 1);
  usa backoff exponencial: base * 2**attempt.
- FLUXO_DOMAIN_OUTBOX_WEBHOOK_DLQ_URL — opcional; após esgotar tentativas, POST de envelope
  {"delivery_failed": true, "attempts", "last_error", "event": {...}} com os mesmos headers
  de autenticação/assinatura (recalculada sobre o novo corpo).
- FLUXO_DOMAIN_OUTBOX_WEBHOOK_PERSIST_FAILURES — default ligado; grava linha em
  webhook_delivery_failures (migracao 007) se principal e DLQ falharem ou se nao houver DLQ.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.request
from typing import Any

from worker.domain_outbox_payload import build_domain_outbox_body, serialize_domain_outbox_body
from worker.webhook_delivery_failure_store import persist_webhook_delivery_failure


def _should_deliver_webhook(event_type: str) -> bool:
    raw = os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_INCLUDE_PREFIXES", "").strip()
    if not raw:
        return True
    prefixes = [p.strip() for p in raw.split(",") if p.strip()]
    if not prefixes:
        return True
    return any(event_type.startswith(p) for p in prefixes)


def _apply_auth_headers(
    req: urllib.request.Request,
    body_bytes: bytes,
    *,
    bearer: str,
    secret: str,
) -> None:
    if bearer:
        req.add_header("Authorization", f"Bearer {bearer}")
    if secret:
        sig = hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
        req.add_header("X-Fluxo-Signature", f"sha256={sig}")


def _post_once(
    url: str,
    body_bytes: bytes,
    *,
    timeout_s: float,
    bearer: str,
    secret: str,
) -> tuple[bool, str]:
    """Retorna (sucesso 2xx, mensagem de erro se falhou)."""
    req = urllib.request.Request(
        url,
        data=body_bytes,
        method="POST",
        headers={"Content-Type": "application/json; charset=utf-8"},
    )
    _apply_auth_headers(req, body_bytes, bearer=bearer, secret=secret)
    try:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            code = int(getattr(resp, "status", None) or resp.getcode())
            if 200 <= code < 300:
                return True, ""
            return False, f"HTTP {code}"
    except urllib.error.HTTPError as exc:
        return False, f"HTTPError {exc.code}: {exc.reason}"
    except urllib.error.URLError as exc:
        return False, f"URLError: {exc.reason}"
    except Exception as exc:  # noqa: BLE001
        return False, f"{type(exc).__name__}: {exc}"


def deliver_domain_outbox_webhook(row: dict[str, Any]) -> None:
    """Falha de rede não reverte o outbox (já committed)."""
    url = os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_URL", "").strip()
    if not url:
        return

    event_type = str(row.get("event_type") or "")
    if not _should_deliver_webhook(event_type):
        return

    body_bytes = serialize_domain_outbox_body(row).encode("utf-8")
    bearer = os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_BEARER", "").strip()
    secret = os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_SECRET", "").strip()
    timeout_s = float(os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_TIMEOUT_SEC", "15") or "15")
    max_attempts = max(1, int(os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_MAX_ATTEMPTS", "3") or "3"))
    backoff_base = float(os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_RETRY_BACKOFF_SEC", "1") or "1")

    last_err = "unknown"
    for attempt in range(max_attempts):
        ok, err = _post_once(url, body_bytes, timeout_s=timeout_s, bearer=bearer, secret=secret)
        if ok:
            return
        last_err = err
        print(f"[domain_outbox] webhook tentativa {attempt + 1}/{max_attempts} falhou: {err}")
        if attempt < max_attempts - 1:
            delay = backoff_base * (2**attempt)
            time.sleep(delay)

    dlq = os.getenv("FLUXO_DOMAIN_OUTBOX_WEBHOOK_DLQ_URL", "").strip()
    if not dlq:
        print(
            f"[domain_outbox] webhook esgotou {max_attempts} tentativas (evento já processado): {last_err}"
        )
        persist_webhook_delivery_failure(
            row,
            attempts=max_attempts,
            last_error=last_err,
            dlq_error=None,
            primary_webhook_url=url,
        )
        return

    envelope = {
        "delivery_failed": True,
        "attempts": max_attempts,
        "last_error": last_err,
        "event": build_domain_outbox_body(row),
    }
    dlq_bytes = json.dumps(envelope, default=str).encode("utf-8")
    ok_dlq, err_dlq = _post_once(dlq, dlq_bytes, timeout_s=timeout_s, bearer=bearer, secret=secret)
    if ok_dlq:
        print(f"[domain_outbox] webhook DLQ aceito após falha principal: {last_err}")
        return

    print(f"[domain_outbox] webhook DLQ também falhou: {err_dlq} (evento já processado)")
    persist_webhook_delivery_failure(
        row,
        attempts=max_attempts,
        last_error=last_err,
        dlq_error=err_dlq,
        primary_webhook_url=url,
    )

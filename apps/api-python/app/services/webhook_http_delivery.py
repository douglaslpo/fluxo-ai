"""POST JSON para URL de webhook (replay na API; espelha assinatura do worker)."""

from __future__ import annotations

import hashlib
import hmac
import json
import urllib.error
import urllib.request
from typing import Any


def post_json_webhook(
    url: str,
    payload: dict[str, Any],
    *,
    timeout_sec: float = 15,
    bearer: str | None = None,
    hmac_secret: str | None = None,
) -> tuple[bool, str]:
    """Retorna (sucesso 2xx, mensagem)."""
    body_bytes = json.dumps(payload, default=str).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body_bytes,
        method="POST",
        headers={"Content-Type": "application/json; charset=utf-8"},
    )
    if bearer:
        req.add_header("Authorization", f"Bearer {bearer}")
    if hmac_secret:
        sig = hmac.new(hmac_secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
        req.add_header("X-Fluxo-Signature", f"sha256={sig}")
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            code = int(getattr(resp, "status", None) or resp.getcode())
            if 200 <= code < 300:
                return True, f"HTTP {code}"
            return False, f"HTTP {code}"
    except urllib.error.HTTPError as exc:
        return False, f"HTTPError {exc.code}: {exc.reason}"
    except urllib.error.URLError as exc:
        return False, f"URLError: {exc.reason}"
    except Exception as exc:  # noqa: BLE001
        return False, f"{type(exc).__name__}: {exc}"

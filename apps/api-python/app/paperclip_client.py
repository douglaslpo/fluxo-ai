"""Cliente HTTP mínimo para chamar a API REST do Paperclip (sem dependências extras)."""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any


class PaperclipApiError(Exception):
    """Erro ao chamar o Paperclip (HTTP não-2xx ou resposta inválida)."""

    def __init__(self, message: str, *, status: int | None = None, body: str | None = None) -> None:
        super().__init__(message)
        self.status = status
        self.body = body


def post_json(
    url: str,
    body: dict[str, Any],
    *,
    bearer_token: str | None,
    timeout_sec: float = 60.0,
    extra_headers: dict[str, str] | None = None,
) -> tuple[int, Any]:
    """
    POST JSON e retorna (status_code, parsed_json_ou_texto).
    Tenta fazer parse de JSON na resposta; se falhar, retorna string.
    """
    data = json.dumps(body).encode("utf-8")
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if bearer_token:
        headers["Authorization"] = f"Bearer {bearer_token}"
    if extra_headers:
        headers.update(extra_headers)

    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            code = resp.getcode()
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace") if e.fp else ""
        raise PaperclipApiError(
            f"Paperclip HTTP {e.code}: {raw[:500]}",
            status=e.code,
            body=raw,
        ) from e
    except urllib.error.URLError as e:
        raise PaperclipApiError(f"Falha de rede ao chamar Paperclip: {e.reason!s}") from e

    if not raw.strip():
        return code, None
    try:
        return code, json.loads(raw)
    except json.JSONDecodeError:
        return code, raw


def wakeup_agent(
    api_base_url: str,
    paperclip_agent_id: str,
    wakeup_body: dict[str, Any],
    *,
    bearer_token: str | None,
    timeout_sec: float = 60.0,
    extra_headers: dict[str, str] | None = None,
) -> tuple[int, Any]:
    """
    Chama POST {api_base}/agents/{id}/wakeup (api_base já inclui /api).
    """
    base = api_base_url.rstrip("/")
    url = f"{base}/agents/{paperclip_agent_id}/wakeup"
    return post_json(
        url,
        wakeup_body,
        bearer_token=bearer_token,
        timeout_sec=timeout_sec,
        extra_headers=extra_headers,
    )

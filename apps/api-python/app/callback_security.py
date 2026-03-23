"""Autenticação de callbacks (runs) vindos do Paperclip / workers externos."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from typing import TYPE_CHECKING

from fastapi import HTTPException, status

from app.config import settings

if TYPE_CHECKING:
    from collections.abc import Mapping


def verify_fluxo_callback_hmac(
    body: bytes,
    headers: Mapping[str, str],
    *,
    secret: str,
    max_skew_sec: int = 300,
) -> None:
    """
    Valida HMAC-SHA256 em hex (minúsculo) sobre a mensagem `{timestamp}.` + body bruto.

    Headers esperados:
    - X-Fluxo-Timestamp: epoch segundos (inteiro)
    - X-Fluxo-Signature: digest hexadecimal
    """
    ts_raw = headers.get("x-fluxo-timestamp") or headers.get("X-Fluxo-Timestamp")
    sig_raw = headers.get("x-fluxo-signature") or headers.get("X-Fluxo-Signature")
    if not ts_raw or not sig_raw:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-Fluxo-Timestamp e X-Fluxo-Signature obrigatorios para HMAC",
        )
    try:
        ts = int(str(ts_raw).strip())
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-Fluxo-Timestamp invalido",
        ) from e
    now = int(time.time())
    if abs(now - ts) > max_skew_sec:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-Fluxo-Timestamp fora da janela permitida",
        )
    msg = f"{ts}.".encode("utf-8") + body
    expected = hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    if not secrets.compare_digest(str(sig_raw).strip().lower(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-Fluxo-Signature invalida",
        )


def extract_callback_api_key(headers: Mapping[str, str], authorization: str) -> str | None:
    """Retorna o segredo enviado como API key (header dedicado ou Bearer)."""
    x = headers.get("x-fluxo-callback-key") or headers.get("X-Fluxo-Callback-Key")
    if x and str(x).strip():
        return str(x).strip()
    auth = authorization.strip()
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return None


def _has_hmac_headers(headers: Mapping[str, str]) -> bool:
    ts = headers.get("x-fluxo-timestamp") or headers.get("X-Fluxo-Timestamp")
    sig = headers.get("x-fluxo-signature") or headers.get("X-Fluxo-Signature")
    return bool(ts and str(ts).strip() and sig and str(sig).strip())


def resolve_agent_run_callback_actor(
    *,
    body: bytes,
    headers: Mapping[str, str],
    conn,
) -> dict:
    """
    Define se o callback é de serviço (Paperclip/worker) ou usuário logado.

    Política:
    - Se `FLUXO_PAPERCLIP_CALLBACK_HMAC_SECRET` existir **e** o cliente enviar
      `X-Fluxo-Timestamp` + `X-Fluxo-Signature`: valida HMAC; se também houver API key
      configurada, exige ambos para serviço.
    - Senão, se houver API key e ela bater: serviço (modo compatível sem HMAC).
    - Senão: Bearer com token de sessão Fluxo (testes manuais / UI).
    """
    hmac_secret = settings.paperclip_callback_hmac_secret
    api_key = settings.paperclip_callback_api_key
    authorization = headers.get("authorization") or headers.get("Authorization") or ""

    if hmac_secret and _has_hmac_headers(headers):
        verify_fluxo_callback_hmac(body, headers, secret=hmac_secret)
        if api_key:
            provided = extract_callback_api_key(headers, authorization)
            if not provided or not secrets.compare_digest(provided, api_key):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="FLUXO_PAPERCLIP_CALLBACK_API_KEY obrigatoria junto ao HMAC",
                )
        return {"auth": "service", "via": "hmac"}

    if api_key:
        provided = extract_callback_api_key(headers, authorization)
        if provided and secrets.compare_digest(provided, api_key):
            return {"auth": "service", "via": "api_key"}

    auth_stripped = authorization.strip()
    if not auth_stripped.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de usuario ou credenciais de callback ausentes",
        )
    token = auth_stripped[7:].strip()
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT u.id, u.email, u.full_name, u.is_platform_admin
            FROM auth_sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = %s AND s.expires_at > NOW() AND u.is_active = TRUE
            """,
            (token,),
        )
        user = cur.fetchone()

    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token invalido")
    return {"auth": "user", "user": user}

"""Testes leves para o parser de X-Fluxo-Idempotency-Key (sem PostgreSQL)."""

from __future__ import annotations

import pytest
from fastapi import HTTPException
from starlette.datastructures import Headers
from starlette.requests import Request

from app.routers.agent_runs import _IDEM_MAX_LEN, _parse_idempotency_key

# ASGI exige chaves de header em minúsculas (bytes).
_IDEM_HEADER_ASGI = b"x-fluxo-idempotency-key"


def _request_with_headers(items: list[tuple[bytes, bytes]]) -> Request:
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.4"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/v1/agents/tasks/x/runs",
        "raw_path": b"/v1/agents/tasks/x/runs",
        "query_string": b"",
        "root_path": "",
        "headers": items,
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 80),
    }
    return Request(scope)


def test_parse_idempotency_key_absent() -> None:
    req = _request_with_headers([])
    assert _parse_idempotency_key(req) is None


def test_parse_idempotency_key_trimmed() -> None:
    req = _request_with_headers([(_IDEM_HEADER_ASGI, b"  my-key-1  ")])
    assert _parse_idempotency_key(req) == "my-key-1"


def test_parse_idempotency_key_lowercase_header() -> None:
    req = _request_with_headers([(b"x-fluxo-idempotency-key", b"abc")])
    assert _parse_idempotency_key(req) == "abc"


def test_parse_idempotency_key_too_long() -> None:
    long_key = "k" * (_IDEM_MAX_LEN + 1)
    req = _request_with_headers([(_IDEM_HEADER_ASGI, long_key.encode())])
    with pytest.raises(HTTPException) as exc_info:
        _parse_idempotency_key(req)
    assert exc_info.value.status_code == 400

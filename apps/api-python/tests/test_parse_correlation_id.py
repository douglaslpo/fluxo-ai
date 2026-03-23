"""Parser opcional X-Fluxo-Correlation-Id (sem PostgreSQL)."""

from __future__ import annotations

from starlette.requests import Request

from app.routers.agent_runs import _CORR_MAX_LEN, _parse_correlation_id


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


def test_parse_correlation_id_absent() -> None:
    assert _parse_correlation_id(_request_with_headers([])) is None


def test_parse_correlation_id_present() -> None:
    req = _request_with_headers([(b"x-fluxo-correlation-id", b"  trace-1  ")])
    assert _parse_correlation_id(req) == "trace-1"


def test_parse_correlation_id_truncates() -> None:
    long_v = "c" * (_CORR_MAX_LEN + 40)
    req = _request_with_headers([(b"x-fluxo-correlation-id", long_v.encode())])
    assert len(_parse_correlation_id(req) or "") == _CORR_MAX_LEN

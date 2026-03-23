"""Parser CSV simples para linhas de conciliação (posted_at, amount, label)."""

from __future__ import annotations

import csv
import io
import re
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any


def _parse_posted_at(raw: str) -> datetime:
    s = raw.strip()
    if not s:
        raise ValueError("data vazia")
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    if "T" in s or re.match(r"^\d{4}-\d{2}-\d{2}", s):
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    parts = s.split("/")
    if len(parts) == 3:
        d, m, y = int(parts[0]), int(parts[1]), int(parts[2])
        if y < 100:
            y += 2000
        return datetime(y, m, d, 12, 0, 0, tzinfo=timezone.utc)
    raise ValueError(f"data nao reconhecida: {raw!r}")


def _parse_amount(raw: str) -> Decimal:
    t = raw.strip()
    if not t:
        raise ValueError("valor vazio")
    if "," in t and "." in t:
        # 1.234,56 (BR) vs 1,234.56 (US): o separador decimal é o último entre vírgula e ponto
        if t.rfind(",") > t.rfind("."):
            t = t.replace(".", "").replace(",", ".")
        else:
            t = t.replace(",", "")
    elif "," in t:
        t = t.replace(",", ".")
    try:
        d = Decimal(t)
    except InvalidOperation as e:
        raise ValueError(f"valor invalido: {raw!r}") from e
    if d == 0:
        raise ValueError("valor nao pode ser zero")
    return d


def _normalize_header(name: str) -> str:
    return name.lower().strip().lstrip("\ufeff")


def parse_bank_reconciliation_csv(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    """
    Retorna (linhas OK para insert, erros por linha do arquivo).
    Cabeçalho aceita: posted_at|data|date, amount|valor, label|descricao|description
    """
    errors: list[str] = []
    rows_ok: list[dict[str, Any]] = []
    f = io.StringIO(content.strip())
    reader = csv.DictReader(f)
    if not reader.fieldnames:
        return [], ["CSV sem cabecalho"]

    col_map: dict[str, str] = {}
    for orig in reader.fieldnames:
        key = _normalize_header(orig)
        col_map[key] = orig

    def pick(*aliases: str) -> str | None:
        for a in aliases:
            if a in col_map:
                return col_map[a]
        return None

    c_date = pick("posted_at", "data", "date", "data_movimento")
    c_amt = pick("amount", "valor", "value")
    c_lbl = pick("label", "descricao", "description", "historico", "memo")
    c_ext = pick("external_id", "id_externo", "fitid")
    if not c_date or not c_amt or not c_lbl:
        return [], [
            "Cabecalho deve conter colunas de data (posted_at|data|date), "
            "valor (amount|valor) e descricao (label|descricao|description)"
        ]

    for i, row in enumerate(reader, start=2):
        if not any((v or "").strip() for v in row.values()):
            continue
        try:
            ds = (row.get(c_date) or "").strip()
            am = (row.get(c_amt) or "").strip()
            lb = (row.get(c_lbl) or "").strip()
            if not lb or len(lb) < 2:
                raise ValueError("label muito curto")
            posted = _parse_posted_at(ds)
            amount = _parse_amount(am)
            ext = (row.get(c_ext) or "").strip() if c_ext else ""
            ext = ext or None
            rows_ok.append(
                {
                    "label": lb[:200],
                    "amount": amount,
                    "posted_at": posted,
                    "external_id": ext[:120] if ext else None,
                }
            )
        except Exception as e:  # noqa: BLE001
            errors.append(f"Linha {i}: {e}")

    return rows_ok, errors

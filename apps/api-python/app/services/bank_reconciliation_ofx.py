"""Parser mínimo OFX 1.x / SGML para transações bancárias (STMTTRN)."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any


def _ofx_tag(block: str, tag: str) -> str | None:
    m = re.search(rf"(?i)<{re.escape(tag)}>([^\n<]+)", block)
    return m.group(1).strip() if m else None


def _parse_ofx_datetime(raw: str) -> datetime:
    s = raw.strip().split("[", 1)[0].strip()
    if len(s) >= 8 and s[:8].isdigit():
        y, mo, d = int(s[0:4]), int(s[4:6]), int(s[6:8])
        h = mi = se = 0
        if len(s) >= 10 and s[8:10].isdigit():
            h = int(s[8:10])
        if len(s) >= 12 and s[10:12].isdigit():
            mi = int(s[10:12])
        if len(s) >= 14 and s[12:14].isdigit():
            se = int(s[12:14])
        return datetime(y, mo, d, h, mi, se, tzinfo=timezone.utc)
    raise ValueError(f"DTPOSTED/DTUSER invalido: {raw!r}")


def _split_stmttrn_blocks(content: str) -> list[str]:
    text = content.replace("\r\n", "\n")
    parts = re.split(r"(?i)<STMTTRN>\s*", text)
    blocks: list[str] = []
    for chunk in parts[1:]:
        end = re.search(r"(?i)(</STMTTRN>|<STMTTRN>|<BANKTRANLIST>|</BANKTRANLIST>|<LEDGERBAL>)", chunk)
        blocks.append(chunk[: end.start()] if end else chunk)
    return blocks


def parse_bank_reconciliation_ofx(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    """
    Retorna (linhas para INSERT em bank_reconciliation_lines, erros por transação).

    Usa TRNAMT, DTPOSTED (ou DTUSER), NAME/MEMO, FITID.
    Valor OFX segue o sinal do extrato (positivo crédito / negativo débito), alinhado ao MVP CSV.
    """
    errors: list[str] = []
    rows_ok: list[dict[str, Any]] = []
    blocks = _split_stmttrn_blocks(content)
    if not blocks and "<STMTTRN>" not in content.upper():
        return [], ["Nenhum bloco STMTTRN encontrado (arquivo OFX sem transacoes?)"]

    for i, block in enumerate(blocks, start=1):
        block = block.strip()
        if not block:
            continue
        try:
            amt_raw = _ofx_tag(block, "TRNAMT")
            if not amt_raw:
                raise ValueError("TRNAMT ausente")
            amount = Decimal(amt_raw.replace(",", "."))
            if amount == 0:
                raise ValueError("TRNAMT zero")

            dt_raw = _ofx_tag(block, "DTPOSTED") or _ofx_tag(block, "DTUSER")
            if not dt_raw:
                raise ValueError("DTPOSTED/DTUSER ausente")
            posted = _parse_ofx_datetime(dt_raw)

            name = (_ofx_tag(block, "NAME") or "").strip()
            memo = (_ofx_tag(block, "MEMO") or "").strip()
            label = " | ".join(p for p in (name, memo) if p) or "OFX"
            label = label[:200]

            fitid = (_ofx_tag(block, "FITID") or "").strip() or None
            ext = fitid[:120] if fitid else None

            rows_ok.append(
                {
                    "label": label,
                    "amount": amount,
                    "posted_at": posted,
                    "external_id": ext,
                }
            )
        except (ValueError, InvalidOperation) as e:
            errors.append(f"Transacao {i}: {e}")

    return rows_ok, errors

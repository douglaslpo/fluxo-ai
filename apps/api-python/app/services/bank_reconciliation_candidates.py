"""Busca de lancamentos de caixa candidatos a conciliar com extrato (uma ou varias linhas agregadas)."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any

from app.services.bank_reconciliation_match import label_tokens_for_match


def fetch_cash_match_candidate_rows(
    cur: Any,
    tenant_id: str,
    line_amount: Decimal,
    posted_at: datetime,
    *,
    date_window_days: int = 0,
    amount_tolerance: Decimal = Decimal("0"),
    require_text_match: bool = False,
    label_text: str = "",
    label_word_similarity_min: float = 0,
    limit: int = 25,
) -> list[Any]:
    """
    Executa SELECT em cash_transactions alinhado a valor/tipo da linha (ou soma),
    janela de datas, tokens opcionais e word_similarity (pg_trgm).
    Levanta erro do Postgres (ex. UndefinedFunction) para o caller tratar.
    """
    la = line_amount
    abs_la = abs(la)
    tokens = label_tokens_for_match(label_text) if require_text_match else []

    hay = "lower(coalesce(description, '') || ' ' || coalesce(category, ''))"
    text_clause = ""
    text_params: list[str] = []
    if require_text_match and tokens:
        parts = [f"position(%s in {hay}) > 0" for _ in tokens]
        text_clause = " AND (" + " OR ".join(parts) + ")"
        text_params = list(tokens)

    label_snip = (label_text or "")[:400]
    use_fuzzy = label_word_similarity_min > 0 and bool(label_snip.strip())
    fuzzy_where = ""
    fuzzy_order = ""
    fuzzy_params_mid: list = []
    fuzzy_params_ord: list = []
    if use_fuzzy:
        fuzzy_where = f"""
                  AND word_similarity(lower(%s::text), {hay}) >= %s::double precision
                """
        fuzzy_order = f"""
                  word_similarity(lower(%s::text), {hay}) DESC NULLS LAST,
                """
        fuzzy_params_mid = [label_snip, float(label_word_similarity_min)]
        fuzzy_params_ord = [label_snip]

    sql = f"""
                SELECT id, type, amount, category, occurred_at
                FROM cash_transactions
                WHERE tenant_id = %s
                  AND (
                    (type = 'inflow' AND %s::numeric > 0 AND ABS(amount - %s) <= %s)
                    OR (type = 'outflow' AND %s::numeric < 0 AND ABS(amount - %s) <= %s)
                  )
                  AND ABS(
                    (DATE(timezone('UTC', occurred_at))
                     - DATE(timezone('UTC', %s::timestamptz)))::integer
                  ) <= %s
                  {text_clause}
                  {fuzzy_where}
                  AND id NOT IN (
                    SELECT cash_transaction_id FROM bank_reconciliation_lines
                    WHERE tenant_id = %s
                      AND cash_transaction_id IS NOT NULL
                      AND status = 'matched'
                  )
                ORDER BY {fuzzy_order}
                  ABS(
                    (DATE(timezone('UTC', occurred_at))
                     - DATE(timezone('UTC', %s::timestamptz)))::integer
                  ) ASC,
                  occurred_at ASC,
                  ABS(
                    CASE
                      WHEN %s::numeric > 0 THEN amount - %s::numeric
                      ELSE amount - ABS(%s::numeric)
                    END
                  ) ASC
                LIMIT %s
            """
    params: list = [
        tenant_id,
        la,
        la,
        amount_tolerance,
        la,
        abs_la,
        amount_tolerance,
        posted_at,
        date_window_days,
        *text_params,
        *fuzzy_params_mid,
        tenant_id,
        *fuzzy_params_ord,
        posted_at,
        la,
        la,
        la,
        limit,
    ]
    cur.execute(sql, tuple(params))
    return cur.fetchall()

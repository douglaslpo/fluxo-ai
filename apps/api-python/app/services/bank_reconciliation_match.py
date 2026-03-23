"""Heurísticas para sugestão de match extrato ↔ livro de caixa."""

from __future__ import annotations

import re


def label_tokens_for_match(label: str, *, max_tokens: int = 5, min_len: int = 3) -> list[str]:
    """
    Extrai palavras da descrição do extrato para filtro opcional em candidatos (position/LIKE seguro).
    Apenas caracteres alfanuméricos e underscore; acentos preservados onde existirem no label.
    """
    if not (label or "").strip():
        return []
    words = re.findall(r"[\wÀ-ÿ]+", label, re.UNICODE)
    out: list[str] = []
    seen: set[str] = set()
    for w in words:
        if len(w) < min_len:
            continue
        low = w.lower()
        if low in seen:
            continue
        seen.add(low)
        out.append(low)
        if len(out) >= max_tokens:
            break
    return out

"""Parser OFX e tokens de texto para conciliação."""

from decimal import Decimal

from app.services.bank_reconciliation_match import label_tokens_for_match
from app.services.bank_reconciliation_ofx import parse_bank_reconciliation_ofx


def test_label_tokens_dedup_and_min_len() -> None:
    assert label_tokens_for_match("PIX ACME 12 ac") == ["pix", "acme"]
    assert label_tokens_for_match("ab") == []


def test_parse_ofx_stmttrn_basic() -> None:
    ofx = """
OFXHEADER:100
DATA:OFXSGML
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20240315120000
<TRNAMT>-250.50
<FITID>abc-1
<NAME>TED FORNECEDOR
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20240316120000.000[-3:BRT]
<TRNAMT>1000.00
<FITID>abc-2
<NAME>PIX CLIENTE
<MEMO>ref 99
</STMTTRN>
"""
    rows, errors = parse_bank_reconciliation_ofx(ofx)
    assert not errors
    assert len(rows) == 2
    assert rows[0]["amount"] == Decimal("-250.50")
    assert rows[0]["external_id"] == "abc-1"
    assert "TED FORNECEDOR" in rows[0]["label"]
    assert rows[1]["amount"] == Decimal("1000.00")
    assert "PIX CLIENTE" in rows[1]["label"]
    assert "ref 99" in rows[1]["label"]

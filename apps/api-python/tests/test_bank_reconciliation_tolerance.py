"""Tolerancia de valor na conciliacao extrato x livro."""

from decimal import Decimal

import pytest
from fastapi import HTTPException

from app.routers.bank_reconciliation import _validate_amounts_for_match


def test_validate_exact_positive() -> None:
    _validate_amounts_for_match(Decimal("100"), "inflow", Decimal("100"), tolerance=Decimal("0"))


def test_validate_tolerance_positive() -> None:
    _validate_amounts_for_match(Decimal("100"), "inflow", Decimal("100.01"), tolerance=Decimal("0.02"))


def test_validate_rejects_outside_tolerance_positive() -> None:
    with pytest.raises(HTTPException) as ei:
        _validate_amounts_for_match(Decimal("100"), "inflow", Decimal("100.10"), tolerance=Decimal("0.05"))
    assert ei.value.status_code == 400


def test_validate_tolerance_negative_line() -> None:
    _validate_amounts_for_match(Decimal("-250.5"), "outflow", Decimal("250.49"), tolerance=Decimal("0.02"))


def test_validate_rejects_wrong_type() -> None:
    with pytest.raises(HTTPException):
        _validate_amounts_for_match(Decimal("100"), "outflow", Decimal("100"), tolerance=Decimal("0"))

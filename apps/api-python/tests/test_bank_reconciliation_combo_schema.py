"""Schema do request de candidatos combo (multi-linha)."""

import pytest
from pydantic import ValidationError

from app.schemas import BankReconciliationComboMatchRequest
from uuid import uuid4


def test_combo_requires_two_line_ids() -> None:
    with pytest.raises(ValidationError):
        BankReconciliationComboMatchRequest(line_ids=[uuid4()])


def test_combo_accepts_two_ids() -> None:
    a, b = uuid4(), uuid4()
    m = BankReconciliationComboMatchRequest(line_ids=[a, b])
    assert len(m.line_ids) == 2

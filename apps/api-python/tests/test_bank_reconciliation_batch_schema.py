"""Schema do request de match em lote (N linhas → um cash_transaction)."""

from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas import BankReconciliationBatchMatchRequest


def test_batch_requires_two_line_ids() -> None:
    with pytest.raises(ValidationError):
        BankReconciliationBatchMatchRequest(
            line_ids=[uuid4()],
            cash_transaction_id=uuid4(),
        )


def test_batch_accepts_two_ids() -> None:
    a, b, cash = uuid4(), uuid4(), uuid4()
    m = BankReconciliationBatchMatchRequest(line_ids=[a, b], cash_transaction_id=cash)
    assert len(m.line_ids) == 2
    assert m.cash_transaction_id == cash

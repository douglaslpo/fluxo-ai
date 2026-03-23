"""
Linhas de extrato para conciliação com o livro de caixa (MVP).
"""

import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from psycopg.errors import UndefinedFunction, UndefinedTable

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import (
    BankReconciliationBatchMatchRequest,
    BankReconciliationComboMatchRequest,
    BankReconciliationComboMatchResponse,
    BankReconciliationImportResponse,
    BankReconciliationLineCreateRequest,
    BankReconciliationLineMatchRequest,
    BankReconciliationLineResponse,
    CashMatchCandidateResponse,
)
from app.services.bank_reconciliation_candidates import fetch_cash_match_candidate_rows
from app.services.bank_reconciliation_csv import parse_bank_reconciliation_csv
from app.services.bank_reconciliation_ofx import parse_bank_reconciliation_ofx
from app.services.domain_outbox import enqueue_domain_event

router = APIRouter(
    prefix="/v1/tenants/{tenant_id}/bank-reconciliation-lines",
    tags=["bank-reconciliation"],
)


def _import_lines_batch(
    conn,
    *,
    tenant_id: str,
    actor_user_id: str,
    rows_ok: list[dict],
    parse_errors: list[str],
    file_name: str,
    audit_action: str,
    source: str,
) -> BankReconciliationImportResponse:
    """Insere lote + auditoria + outbox; faz commit. Levanta HTTPException 503 se tabela ausente."""
    if not rows_ok:
        return BankReconciliationImportResponse(created=0, parse_errors=parse_errors)

    batch_id = str(uuid.uuid4())
    batch_params = [
        (tenant_id, r["label"], r["amount"], r["posted_at"], r["external_id"]) for r in rows_ok
    ]
    try:
        with conn.cursor() as cur:
            cur.executemany(
                """
                INSERT INTO bank_reconciliation_lines (tenant_id, label, amount, posted_at, external_id)
                VALUES (%s, %s, %s, %s, %s)
                """,
                batch_params,
            )
            write_audit_log(
                conn,
                tenant_id=tenant_id,
                actor_user_id=actor_user_id,
                action=audit_action,
                resource_type="bank_reconciliation_import",
                resource_id=batch_id,
                details={
                    "created": len(rows_ok),
                    "file_name": file_name,
                    "parse_error_count": len(parse_errors),
                    "source": source,
                },
            )
        enqueue_domain_event(
            conn,
            tenant_id=tenant_id,
            event_type="cashflow.bank_lines.imported",
            resource_type="bank_reconciliation_import",
            resource_id=batch_id,
            payload={"count": len(rows_ok), "file_name": file_name, "source": source},
        )
        conn.commit()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela bank_reconciliation_lines ausente. Aplique migracao 006.",
        ) from None

    return BankReconciliationImportResponse(created=len(rows_ok), parse_errors=parse_errors)


def _validate_amounts_for_match(
    line_amount: Decimal,
    tx_type: str,
    tx_amount: Decimal,
    *,
    tolerance: Decimal = Decimal("0"),
) -> None:
    tol = max(Decimal("0"), tolerance)
    if line_amount > 0:
        if tx_type != "inflow" or abs(tx_amount - line_amount) > tol:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Para linha positiva (credito), o lancamento deve ser inflow com valor dentro da tolerancia",
            )
    elif line_amount < 0:
        if tx_type != "outflow" or abs(tx_amount - abs(line_amount)) > tol:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Para linha negativa (debito), o lancamento deve ser outflow com valor absoluto dentro da tolerancia",
            )


@router.post("", response_model=BankReconciliationLineResponse)
def create_bank_line(
    tenant_id: str,
    payload: BankReconciliationLineCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> BankReconciliationLineResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:create",
        conn=conn,
    )
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO bank_reconciliation_lines (tenant_id, label, amount, posted_at, external_id)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id, tenant_id, label, amount, posted_at, external_id, status,
                          cash_transaction_id, created_at, updated_at
                """,
                (
                    tenant_id,
                    payload.label,
                    payload.amount,
                    payload.posted_at,
                    payload.external_id,
                ),
            )
            row = cur.fetchone()
            write_audit_log(
                conn,
                tenant_id=tenant_id,
                actor_user_id=str(current_user["id"]),
                action="bank_reconciliation_line.created",
                resource_type="bank_reconciliation_line",
                resource_id=str(row["id"]),
                details={"amount": str(payload.amount), "label": payload.label},
            )
        conn.commit()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela bank_reconciliation_lines ausente. Aplique migracao 006.",
        ) from None
    return BankReconciliationLineResponse(**row)


@router.get("", response_model=list[BankReconciliationLineResponse])
def list_bank_lines(
    tenant_id: str,
    status_filter: str | None = None,
    limit: int = 50,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[BankReconciliationLineResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:list",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 200)
    q = """
        SELECT id, tenant_id, label, amount, posted_at, external_id, status,
               cash_transaction_id, created_at, updated_at
        FROM bank_reconciliation_lines
        WHERE tenant_id = %s
    """
    params: list = [tenant_id]
    if status_filter:
        if status_filter not in ("pending", "matched", "dismissed"):
            raise HTTPException(status_code=400, detail="status invalido")
        q += " AND status = %s"
        params.append(status_filter)
    q += " ORDER BY posted_at DESC LIMIT %s"
    params.append(safe_limit)
    try:
        with conn.cursor() as cur:
            cur.execute(q, tuple(params))
            rows = cur.fetchall()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela bank_reconciliation_lines ausente. Aplique migracao 006.",
        ) from None
    return [BankReconciliationLineResponse(**r) for r in rows]


@router.post("/import-csv", response_model=BankReconciliationImportResponse)
async def import_bank_lines_csv(
    tenant_id: str,
    file: UploadFile = File(...),
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> BankReconciliationImportResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:create",
        conn=conn,
    )
    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Arquivo deve estar em UTF-8 (use utf-8-sig ao exportar).",
        ) from e

    rows_ok, parse_errors = parse_bank_reconciliation_csv(text)
    return _import_lines_batch(
        conn,
        tenant_id=tenant_id,
        actor_user_id=str(current_user["id"]),
        rows_ok=rows_ok,
        parse_errors=parse_errors,
        file_name=file.filename or "",
        audit_action="bank_reconciliation_lines.import_csv",
        source="csv",
    )


@router.post("/import-ofx", response_model=BankReconciliationImportResponse)
async def import_bank_lines_ofx(
    tenant_id: str,
    file: UploadFile = File(...),
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> BankReconciliationImportResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:create",
        conn=conn,
    )
    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1", errors="replace")

    rows_ok, parse_errors = parse_bank_reconciliation_ofx(text)
    return _import_lines_batch(
        conn,
        tenant_id=tenant_id,
        actor_user_id=str(current_user["id"]),
        rows_ok=rows_ok,
        parse_errors=parse_errors,
        file_name=file.filename or "",
        audit_action="bank_reconciliation_lines.import_ofx",
        source="ofx",
    )


@router.post("/match-combo-candidates", response_model=BankReconciliationComboMatchResponse)
def combo_match_candidates(
    tenant_id: str,
    body: BankReconciliationComboMatchRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> BankReconciliationComboMatchResponse:
    """
    Varias linhas de extrato pendentes (mesmo tenant) com soma S: sugere lancamentos de caixa
    com valor ~|S| e tipo inflow/outflow coerente com o sinal de S. Data de referencia = maior posted_at do conjunto.
    Cada linha pode depois ser conciliada manualmente com o mesmo cash_transaction_id (N linhas -> 1 lancamento).
    """
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:list",
        conn=conn,
    )
    ids = [str(x) for x in body.line_ids]
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, amount, posted_at, label, status
                FROM bank_reconciliation_lines
                WHERE tenant_id = %s AND id = ANY(%s::uuid[])
                """,
                (tenant_id, ids),
            )
            rows = list(cur.fetchall())
            if len(rows) != len(body.line_ids):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Uma ou mais linhas nao existem neste tenant",
                )
            for r in rows:
                if r["status"] != "pending":
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Todas as linhas devem estar pendentes",
                    )
            la = sum(Decimal(str(r["amount"])) for r in rows)
            if la == 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Soma dos valores nao pode ser zero",
                )
            posted_at = max(r["posted_at"] for r in rows)
            label_combined = " | ".join((r.get("label") or "").strip() for r in rows if (r.get("label") or "").strip())[
                :600
            ]
            cands = fetch_cash_match_candidate_rows(
                cur,
                tenant_id,
                la,
                posted_at,
                date_window_days=body.date_window_days,
                amount_tolerance=body.amount_tolerance,
                require_text_match=body.require_text_match,
                label_text=label_combined,
                label_word_similarity_min=body.label_word_similarity_min,
                limit=body.limit,
            )
    except UndefinedFunction as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Funcao word_similarity indisponivel. Aplique migracao 007 (CREATE EXTENSION pg_trgm).",
        ) from e
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela ausente. Aplique migracao 006.",
        ) from None

    return BankReconciliationComboMatchResponse(
        combined_amount=la,
        line_count=len(rows),
        line_ids=body.line_ids,
        reference_posted_at=posted_at,
        candidates=[CashMatchCandidateResponse(**r) for r in cands],
    )


@router.post("/match-batch", response_model=list[BankReconciliationLineResponse])
def match_batch_bank_lines(
    tenant_id: str,
    body: BankReconciliationBatchMatchRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[BankReconciliationLineResponse]:
    """
    Transacao unica: N linhas pendentes -> mesmo cash_transaction_id.
    A soma dos valores das linhas deve casar com o lancamento (inflow/outflow + tolerancia).
    """
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:match",
        conn=conn,
    )
    ids = [str(x) for x in body.line_ids]
    cash_id = str(body.cash_transaction_id)
    tol = body.amount_tolerance if body.amount_tolerance is not None else Decimal("0")
    updated_rows: list = []
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, amount, status
                FROM bank_reconciliation_lines
                WHERE tenant_id = %s AND id = ANY(%s::uuid[])
                ORDER BY id
                FOR UPDATE
                """,
                (tenant_id, ids),
            )
            lines_locked = list(cur.fetchall())
            if len(lines_locked) != len(body.line_ids):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Uma ou mais linhas nao existem neste tenant",
                )
            for ln in lines_locked:
                if ln["status"] != "pending":
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Todas as linhas devem estar pendentes",
                    )

            cur.execute(
                """
                SELECT type, amount FROM cash_transactions
                WHERE id = %s AND tenant_id = %s
                """,
                (cash_id, tenant_id),
            )
            tx = cur.fetchone()
            if not tx:
                raise HTTPException(status_code=400, detail="Lancamento de caixa invalido")

            total_la = sum(Decimal(str(ln["amount"])) for ln in lines_locked)
            if total_la == 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Soma dos valores nao pode ser zero",
                )
            tx_amt = Decimal(str(tx["amount"]))
            _validate_amounts_for_match(total_la, tx["type"], tx_amt, tolerance=tol)

            for ln in lines_locked:
                lid = str(ln["id"])
                line_amt = Decimal(str(ln["amount"]))
                cur.execute(
                    """
                    UPDATE bank_reconciliation_lines
                    SET status = 'matched',
                        cash_transaction_id = %s,
                        updated_at = NOW()
                    WHERE id = %s AND tenant_id = %s
                    RETURNING id, tenant_id, label, amount, posted_at, external_id, status,
                              cash_transaction_id, created_at, updated_at
                    """,
                    (cash_id, lid, tenant_id),
                )
                updated = cur.fetchone()
                updated_rows.append(updated)
                write_audit_log(
                    conn,
                    tenant_id=tenant_id,
                    actor_user_id=str(current_user["id"]),
                    action="bank_reconciliation_line.matched",
                    resource_type="bank_reconciliation_line",
                    resource_id=lid,
                    details={"cash_transaction_id": cash_id, "batch_match": True},
                )
                enqueue_domain_event(
                    conn,
                    tenant_id=tenant_id,
                    event_type="cashflow.bank_line.matched",
                    resource_type="bank_reconciliation_line",
                    resource_id=lid,
                    payload={
                        "cash_transaction_id": cash_id,
                        "amount": str(line_amt),
                        "batch_match": True,
                    },
                )
        conn.commit()
    except HTTPException:
        conn.rollback()
        raise
    except UndefinedTable:
        conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela ausente. Aplique migracao 006.",
        ) from None

    return [BankReconciliationLineResponse(**r) for r in updated_rows]


@router.get("/{line_id}/match-candidates", response_model=list[CashMatchCandidateResponse])
def list_match_candidates(
    tenant_id: str,
    line_id: str,
    date_window_days: int = Query(0, ge=0, le=14, description="Dias +/- em torno da data da linha (UTC)"),
    amount_tolerance: Decimal = Query(
        Decimal("0"),
        ge=0,
        le=10,
        description="Diferenca maxima em R$ entre valor do extrato e do lancamento (0 = exato)",
    ),
    require_text_match: bool = Query(
        False,
        description="Exige que pelo menos um token da descricao do extrato apareca em categoria/descricao do caixa",
    ),
    label_word_similarity_min: float = Query(
        0,
        ge=0,
        le=1,
        description="Se > 0, exige word_similarity(label extrato vs descricao+categoria) >= limiar (requer extensao pg_trgm / migracao 007)",
    ),
    limit: int = Query(25, ge=1, le=100),
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[CashMatchCandidateResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:list",
        conn=conn,
    )
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT amount, posted_at, label FROM bank_reconciliation_lines
                WHERE id = %s AND tenant_id = %s
                """,
                (line_id, tenant_id),
            )
            line = cur.fetchone()
            if not line:
                raise HTTPException(status_code=404, detail="Linha nao encontrada")

            la = Decimal(str(line["amount"]))
            posted_at = line["posted_at"]
            cands = fetch_cash_match_candidate_rows(
                cur,
                tenant_id,
                la,
                posted_at,
                date_window_days=date_window_days,
                amount_tolerance=amount_tolerance,
                require_text_match=require_text_match,
                label_text=line.get("label") or "",
                label_word_similarity_min=label_word_similarity_min,
                limit=limit,
            )
    except UndefinedFunction as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Funcao word_similarity indisponivel. Aplique migracao 007 (CREATE EXTENSION pg_trgm).",
        ) from e
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela ausente. Aplique migracao 006.",
        ) from None

    return [CashMatchCandidateResponse(**r) for r in cands]


@router.patch("/{line_id}/match", response_model=BankReconciliationLineResponse)
def match_bank_line(
    tenant_id: str,
    line_id: str,
    body: BankReconciliationLineMatchRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> BankReconciliationLineResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:match",
        conn=conn,
    )
    cash_id = str(body.cash_transaction_id)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, status, amount FROM bank_reconciliation_lines
                WHERE id = %s AND tenant_id = %s
                FOR UPDATE
                """,
                (line_id, tenant_id),
            )
            line = cur.fetchone()
            if not line:
                raise HTTPException(status_code=404, detail="Linha nao encontrada")
            if line["status"] != "pending":
                raise HTTPException(status_code=409, detail="Linha nao esta pendente")

            cur.execute(
                """
                SELECT type, amount FROM cash_transactions
                WHERE id = %s AND tenant_id = %s
                """,
                (cash_id, tenant_id),
            )
            tx = cur.fetchone()
            if not tx:
                raise HTTPException(status_code=400, detail="Lancamento de caixa invalido")

            line_amt = Decimal(str(line["amount"]))
            tx_amt = Decimal(str(tx["amount"]))
            tol = body.amount_tolerance if body.amount_tolerance is not None else Decimal("0")
            _validate_amounts_for_match(line_amt, tx["type"], tx_amt, tolerance=tol)

            cur.execute(
                """
                UPDATE bank_reconciliation_lines
                SET status = 'matched',
                    cash_transaction_id = %s,
                    updated_at = NOW()
                WHERE id = %s AND tenant_id = %s
                RETURNING id, tenant_id, label, amount, posted_at, external_id, status,
                          cash_transaction_id, created_at, updated_at
                """,
                (cash_id, line_id, tenant_id),
            )
            updated = cur.fetchone()
            write_audit_log(
                conn,
                tenant_id=tenant_id,
                actor_user_id=str(current_user["id"]),
                action="bank_reconciliation_line.matched",
                resource_type="bank_reconciliation_line",
                resource_id=line_id,
                details={"cash_transaction_id": cash_id},
            )
        enqueue_domain_event(
            conn,
            tenant_id=tenant_id,
            event_type="cashflow.bank_line.matched",
            resource_type="bank_reconciliation_line",
            resource_id=line_id,
            payload={
                "cash_transaction_id": cash_id,
                "amount": str(line_amt),
            },
        )
        conn.commit()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela ausente. Aplique migracao 006.",
        ) from None
    return BankReconciliationLineResponse(**updated)


@router.patch("/{line_id}/dismiss", response_model=BankReconciliationLineResponse)
def dismiss_bank_line(
    tenant_id: str,
    line_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> BankReconciliationLineResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="bank_reconciliation:dismiss",
        conn=conn,
    )
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, status FROM bank_reconciliation_lines
                WHERE id = %s AND tenant_id = %s
                FOR UPDATE
                """,
                (line_id, tenant_id),
            )
            line = cur.fetchone()
            if not line:
                raise HTTPException(status_code=404, detail="Linha nao encontrada")
            if line["status"] != "pending":
                raise HTTPException(status_code=409, detail="Linha nao esta pendente")

            cur.execute(
                """
                UPDATE bank_reconciliation_lines
                SET status = 'dismissed',
                    cash_transaction_id = NULL,
                    updated_at = NOW()
                WHERE id = %s AND tenant_id = %s
                RETURNING id, tenant_id, label, amount, posted_at, external_id, status,
                          cash_transaction_id, created_at, updated_at
                """,
                (line_id, tenant_id),
            )
            updated = cur.fetchone()
            write_audit_log(
                conn,
                tenant_id=tenant_id,
                actor_user_id=str(current_user["id"]),
                action="bank_reconciliation_line.dismissed",
                resource_type="bank_reconciliation_line",
                resource_id=line_id,
                details={},
            )
        enqueue_domain_event(
            conn,
            tenant_id=tenant_id,
            event_type="cashflow.bank_line.dismissed",
            resource_type="bank_reconciliation_line",
            resource_id=line_id,
            payload={},
        )
        conn.commit()
    except UndefinedTable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabela ausente. Aplique migracao 006.",
        ) from None
    return BankReconciliationLineResponse(**updated)

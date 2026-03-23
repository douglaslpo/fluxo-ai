# API Fluxo (FastAPI)

## Desenvolvimento

```bash
pip install -e ".[dev]"
python -m uvicorn app.main:app --reload --port 8000
```

## Testes

```bash
pytest -q
```

Inclui parsers de headers (`X-Fluxo-Idempotency-Key`, `X-Fluxo-Correlation-Id`) sem PostgreSQL.

## Saúde

- `GET /health` — processo vivo
- `GET /health/db` — PostgreSQL + tabela `agent_run_idempotency` (idempotência do callback Paperclip)

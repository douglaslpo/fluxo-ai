---
name: fluxo-synthetic-data-seed
description: Gerar ou aplicar dados sintéticos Fluxo AI no Postgres (tenant synthetic-marazul) para demos e análise.
---

# Seed sintético Fluxo AI

## Aplicar

1. Migrações 001–007 aplicadas.
2. `infra/docker/postgres/apply-seed-synthetic-demo.ps1 -UseDockerExec` (ou `DATABASE_URL` + psql).
3. Login: `synthetic.owner@fluxo.seed` → `GET /v1/tenants/my` para o UUID.

## Ficheiros

- `infra/docker/postgres/seed-synthetic-demo.sql`
- `docs/data/synthetic-seed-overview.md`

## Regras

- Reexecução **apaga** o tenant `synthetic-marazul` (CASCADE).
- Não confundir com base **Paperclip** — seed é só `fluxoai`.

# Dados sintéticos (seed) — Fluxo AI

Conjunto **fictício** para **análise**, **UX**, **projeção**, **RAG** e **integrações** — sem PII real.

## O que é gerado

| Área | Conteúdo |
|------|-----------|
| **Tenant** | `synthetic-marazul` — “Padaria Mar Azul Ltda (sintetico)” |
| **Utilizador** | `synthetic.owner@fluxo.seed` (owner). Opcional: `admin@demo.com` recebe papel **analyst** se já existir. |
| **Caixa** | ~40 lançamentos (últimos ~75 dias): vendas, insumos, folha, aluguel, impostos, etc. |
| **AR / AP** | Títulos abertos e liquidados/pagos com vínculo a lançamentos de caixa. |
| **Documentos** | 2 ficheiros “virtuais” + **chunks** para retrieval (`fluxo_de_caixa`). |
| **Conciliação** | Linhas de extrato (pendentes + 1 **matched**). |
| **Projeção** | 1 registo em `cash_forecasts` com snapshot JSON ilustrativo. |
| **Tickets** | 2 tickets de suporte. |
| **Agentes** | 2 `agent_tasks` + 1 `agent_run` concluído. |
| **LLM** | 1 `llm_provider` ativo (`openai` / `gpt-4o-mini`) para o tenant. |

## Aplicar o seed

**Docker (recomendado):**

```powershell
cd infra\docker\postgres
.\apply-seed-synthetic-demo.ps1 -UseDockerExec
```

**Postgres local:**

```powershell
$env:DATABASE_URL = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
cd infra\docker\postgres
.\apply-seed-synthetic-demo.ps1
```

**Linux / macOS:**

```bash
export DATABASE_URL=postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai
cd infra/docker/postgres
./apply-seed-synthetic-demo.sh
# ou: ./apply-seed-synthetic-demo.sh --docker-exec
```

Requisito: migrações **001–009** já aplicadas (`apply-all-migrations.ps1` / `apply-all-migrations.sh`). O script `.sh` define a senha de demo `FluxoDemo!2025` para `synthetic.owner@fluxo.seed` (login na API).

## Usar na UI

1. `POST /v1/auth/login` com `email`: `synthetic.owner@fluxo.seed` e `password`: `FluxoDemo!2025` (após aplicar o seed com `apply-seed-synthetic-demo.ps1` ou `apply-seed-synthetic-demo.sh`, que gravam o `password_hash`).
2. Listar tenants (`GET /v1/tenants` conforme a API expõe) ou criar associação — o seed já cria **membership** owner.
3. No **web-next**, use esse login e o **UUID** do tenant `synthetic-marazul` (sessão / lista de empresas).

**Nota:** o primeiro utilizador criado na base vira admin da plataforma; o seed **não** remove isso. `admin@demo.com` pode coexistir e, se existir, ganha acesso **analyst** ao tenant sintético.

## Paperclip

Este seed **não** grava no Postgres do Paperclip. Agentes e plugins Paperclip continuam independentes; use o mesmo tenant UUID nas tools (`payload.fluxoAi.tenantId`).

## Padaria do João + `admin@demo.com`

| Área | Conteúdo |
|------|-----------|
| **Tenant** | `padaria-do-joao` — “Padaria do João (sintético)” |
| **Utilizador** | `admin@demo.com` como **owner** (não cria utilizador novo). |
| **Dados** | Caixa (~46 + ~13 lançamentos extra estilo extrato), AR/AP com títulos B2B/B2C fictícios, RAG, conciliação, projeção, tickets, agentes, LLM. Botões no web-next usam o ficheiro `lib/demo/padaria-realistic-dataset.ts` alinhado a este seed. |

**Aplicar:**

```powershell
$env:DATABASE_URL = "postgresql://fluxoai:fluxoai@127.0.0.1:5432/fluxoai"
cd infra\docker\postgres
.\apply-seed-padaria-joao.ps1
```

Requisitos: `admin@demo.com` já existir; migração **008** recomendada para login com senha na UI.

Reexecutar o script **apaga** só o tenant `padaria-do-joao` e recria (CASCADE).

## Ficheiros

- SQL: `infra/docker/postgres/seed-synthetic-demo.sql`
- Script: `infra/docker/postgres/apply-seed-synthetic-demo.ps1`
- SQL (admin + Padaria do João): `infra/docker/postgres/seed-synthetic-padaria-joao.sql`
- Script: `infra/docker/postgres/apply-seed-padaria-joao.ps1`

## Limpeza

Executar o seed de novo **apaga** o tenant `synthetic-marazul` e recria (CASCADE).

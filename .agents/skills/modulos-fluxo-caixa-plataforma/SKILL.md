---
name: modulos-fluxo-caixa-plataforma
description: Planejamento e fronteiras do domínio de fluxo de caixa na plataforma Fluxo AI, composição com RAG, agentes e Paperclip. Use ao desenhar AR/AP, refatorar web-next, ou alinhar integrações entre módulos.
---

# Módulos de fluxo de caixa na plataforma

## Ambiente local (Windows)

- `scripts/Fluxo-Local-Iniciar.cmd` — Docker + migrações completas; guia `docs/operations/fluxo-local-windows.md`.
- **BD/Redis já locais:** `scripts/Fluxo-Local-Apps.cmd` ou `fluxo-local-apps.ps1` — API :8000, web :3000, admin :3001; doc `docs/operations/fluxo-local-apps.md`.
- Evolução do schema: `infra/docker/postgres/apply-all-migrations.ps1` + `MIGRATIONS.md`.

## Fonte de verdade

Leia e siga o plano estruturado em:

**`docs/architecture/modulos-fluxo-caixa-composicao.md`**

Há também **ADR 0002** em `docs/adr/0002-modulos-dominio-fluxo-caixa.md`.

## Resumo executivo

- **MVP de caixa hoje:** `cash_transactions` + `financial-summary` (API) e home `web-next`.
- **Não existe pasta `fluxo-de-caixa`** no repo; o domínio está distribuído conforme o doc de arquitetura.
- **Composição:** IAM → caixa / RAG / agentes / tickets; agentes ↔ Paperclip via contratos em `services/paperclip-integration` e plugin `plugin-fluxo-ai-bridge`.
- **Fase A:** `lib/domain/{cashflow,rag,agents}`, `lib/api/*`, `features/cashflow`, `features/integrations/RagAgentHandoffCard`, `docs/architecture/vocabulario-micro-area-categoria.md`.
- **Fase B:** migração 003, AR/AP API+UI, presets com `domain`/`suggestedApis`, preset `liquidity-forecast-review`.
- **Fase C:** `cash-projection`, `cash_forecasts` (004), `paperclip-fluxo-read-apis.md`.
- **Fase D:** `domain_outbox` (005), worker + Redis Pub/Sub + Stream + webhook (`FLUXO_DOMAIN_OUTBOX_WEBHOOK_*`) + migr. **007** (`webhook_delivery_failures`, `pg_trgm`).
- **Conciliação (MVP):** 006 + 007; **`POST match-combo-candidates`** (preview soma N linhas); **`POST match-batch`** (N→1 atômico); **`GET webhook-delivery-failures`** (tenant) + **`GET /v1/platform/webhook-delivery-failures`** + **`POST .../replay`** (admin); serviço `bank_reconciliation_candidates.py`; doc tools `docs/integrations/paperclip-conciliacao-tools.md`; **plugin** `paperclip/packages/plugins/examples/plugin-fluxo-reconciliation`. Próximo: políticas de agente + tool `match-candidates` por linha no plugin se necessário.

## Integração com outros skills

- **Paperclip / handoff:** `.agents/skills/paperclip-consumo-integracao/SKILL.md`
- **Runbook Windows DB:** `.agents/skills/paperclip-windows-db-workaround/SKILL.md` (se ambiente Paperclip)

## Regras rápidas

1. Novas rotas: **um módulo = um router** (ou subconjunto coerente), sempre com `tenant_id` e RBAC.
2. Paperclip chama apenas a **API Fluxo**, com idempotência/correlation já padronizadas.
3. Evitar router A executar SQL profundo de tabelas do módulo B sem serviço compartilhado explícito.

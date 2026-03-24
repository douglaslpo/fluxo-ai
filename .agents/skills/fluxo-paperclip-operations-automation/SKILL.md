---
name: fluxo-paperclip-operations-automation
description: Automação operacional Fluxo AI — outbox de domínio, webhooks, conciliação bancária, callbacks Paperclip, health, dados sintéticos e identidade Fluxo×Paperclip.
---

# Operações e automação Fluxo AI (máquina)

Use quando o trabalho envolver **integração backend**, **workers**, **Paperclip plugins** ou **rotinas de plataforma** (não só UI).

## Mapa rápido

| Área | Onde ler | Componente principal |
|------|----------|----------------------|
| Outbox domínio | `docs/architecture/domain-outbox.md` | `enqueue_domain_event`, worker, Redis Pub/Sub |
| Conciliação Paperclip | `docs/integrations/paperclip-conciliacao-tools.md` | Plugin `plugin-fluxo-reconciliation`, API `bank_reconciliation` |
| Callback Fluxo ↔ Paperclip | `docs/integrations/paperclip-fluxo-callback.md` | `FLUXO_PAPERCLIP_CALLBACK_API_KEY`, HMAC opcional |
| Idempotência runs | `infra/docker/postgres/init/002_*` (ou equivalente) | `agent_run_idempotency`, header `X-Fluxo-Idempotency-Key` |
| Falhas webhook + replay | RBAC + rotas platform | `docs/operations` + `webhook_failures` |
| Identidade | `docs/operations/identity-access-fluxo-paperclip.md` | `users`/`memberships` Fluxo; Paperclip com `tenant_id` |
| Dados sintéticos | `.agents/skills/fluxo-synthetic-data-seed/SKILL.md` | tenant `synthetic-marazul` |
| Smoke API | `services/paperclip-integration/smoke-fluxo-api.ps1` | regressão rápida |

## Checklist de saúde

1. API Fluxo: `GET /health/db` — inclui checagens úteis (ex.: tabela idempotência).
2. Postgres: migrações 001–007+ aplicadas conforme ambiente (`infra/docker/postgres`).
3. Redis: quando `FLUXO_REDIS_URL` definido, outbox pode publicar eventos (`outbox_redis.py`).

## Plugins Paperclip (exemplos no monorepo)

- **`plugin-fluxo-ai-bridge`**: callback de runs, `report-run-to-fluxo`.
- **`plugin-fluxo-treasury-read`**: leitura de APIs Fluxo para tesouraria.
- **`plugin-fluxo-reconciliation`**: candidatos de match, `match-batch`.

Build típico (na pasta `paperclip/`): `pnpm --filter @paperclipai/plugin-fluxo-ai-bridge build` (ajustar nome do pacote ao filtro real).

## Regras de produto

- **Multi-tenant**: sempre `tenant_id` nas rotas e dados.
- Custos operacionais preferencialmente em **R$** na UI.
- Não cruzar dados identificáveis entre tenants sem política explícita.

## Skills relacionadas

- `.agents/skills/modulos-fluxo-caixa-plataforma/SKILL.md` — visão macro AR/AP, Fases C–D, conciliação.
- `.agents/skills/fluxo-paperclip-stack/SKILL.md` — stack Docker completa e portas.
- `.agents/skills/fluxo-paperclip-agent-factory/SKILL.md` — manifesto e seed de agentes.

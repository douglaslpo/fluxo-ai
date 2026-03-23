---
name: fluxo-paperclip-stack
description: Orquestrar ambiente local e integração Fluxo AI + Paperclip (Docker, envs, dispatch, plugins, stack unificada).
---

# Stack Fluxo + Paperclip

Use quando o utilizador quiser **subir tudo junto**, **ligar Fluxo à API Paperclip**, ou **documentar/evoluir** automações entre as duas aplicações.

## Fontes obrigatórias

1. `docs/operations/fluxo-paperclip-full-stack.md` — script `fluxo-local-full-stack.ps1`, portas, `.env`.
2. `docs/operations/identity-access-fluxo-paperclip.md` — **identidade única Fluxo** (`users` + `memberships`), fluxos admin/cliente, Paperclip como runtime de agentes (sem segundo cadastro de pessoa).
3. `docs/architecture/agent-knowledge-platform-evolution.md` — conhecimento por tenant, admin, limites de “aprendizagem”.
4. `services/paperclip-integration/README.md` — dispatch, callback, contratos.
5. `infra/docker/docker-compose.yml` — serviço `paperclip-postgres` (profile `paperclip`, porta host **5433**).

## Comandos rápidos

- Stack completa (Windows): `scripts\Fluxo-Full-Stack.cmd` ou `.\scripts\fluxo-local-full-stack.ps1`
- Só apps Fluxo (BD já a correr): `scripts\Fluxo-Local-Apps.cmd`
- Só infra Fluxo + migrações: `scripts\Fluxo-Local-Iniciar.cmd`

## Regras

- **Dois Postgres em dev:** Fluxo `:5432`, Paperclip `:5433` — não misturar `DATABASE_URL`.
- **Isolamento:** conhecimento financeiro/documental é **por tenant** na API Fluxo; não sugerir partilha de dados entre clientes sem política explícita.
- **Plugins:** bridge (`report-run-to-fluxo`) + leitura (`plugin-fluxo-treasury-read`) + conciliação quando aplicável.
- **Admin:** melhoria contínua via presets/playbooks, auditoria de runs e métricas — ver documento de arquitetura de conhecimento.

## Outras skills

- `.agents/skills/paperclip-bootstrap-br` — arranque Paperclip no ecossistema BR.
- `.agents/skills/paperclip-consumo-integracao` — consumo da API / wakeup.
- `.agents/skills/treasury-ai-copilot-fluxo` — copiloto tesouraria.

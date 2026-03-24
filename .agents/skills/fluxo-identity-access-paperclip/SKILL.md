---
name: fluxo-identity-access-paperclip
description: Identidade e acesso Fluxo (users, memberships) alinhados ao Paperclip como runtime de agentes — tenant_id, admin vs cliente, sem duplicar cadastro de pessoa.
---

# Identidade Fluxo × Paperclip

## Documento principal

Leia **`docs/operations/identity-access-fluxo-paperclip.md`** antes de alterar login, memberships ou integração de agentes.

## Ideias-chave

- **Fluxo** é a fonte de verdade para **utilizadores** e **membros por tenant** (`users`, `memberships` na API Python).
- **Paperclip** executa **agentes** por empresa; o handoff deve carregar **`tenant_id`** (e contexto) para auditoria e isolamento.
- **Admin plataforma** (`apps/admin-web`) vs **app cliente** (`apps/web-next`): fluxos distintos; não misturar credenciais em documentação.

## Quando acionar

- Configurar `FLUXO_PAPERCLIP_AGENT_JWT`, API keys ou variáveis de callback.
- Desenhar novos presets de tarefa que passam `tenantId` / `correlationId` para o Paperclip.
- Revisar RBAC ao expor rotas de replay ou falhas de webhook.

## Relação com outras skills

- `.agents/skills/paperclip-consumo-integracao/SKILL.md` — contratos HTTP.
- `.agents/skills/fluxo-paperclip-operations-automation/SKILL.md` — operações e health.

# Identidade, acesso e integração Fluxo AI + Paperclip

Este documento define **contextos**, **papéis** e **workflows** alinhados a boas práticas de SaaS B2B multi-tenant (RBAC por organização, limites claros entre admin da plataforma e utilizador cliente) e à arquitetura atual do repositório.

## Referências externas (síntese)

- **Multi-tenant B2B:** cada recurso pertence a um `tenant_id`; decisões de autorização são sempre no contexto do tenant ([Auth0](https://auth0.com/blog/demystifying-multi-tenancy-in-a-b2b-saas), [WorkOS](https://workos.com/blog/developers-guide-to-saas-multi-tenant-architecture)).
- **RBAC:** funções (owner, manager, …) com permissões explícitas por ação; evitar “admin” ambíguo ([LoginRadius](https://www.loginradius.com/blog/engineering/rbac-saas-multi-tenant-b2b-platforms)).
- **Provisionamento:** convites / JIT com SSO em empresas maiores; e-mail + sessão em demos e PME ([WorkOS user management](https://workos.com/blog/user-management-for-b2b-saas)).

## Três contextos de utilizador

| Contexto | Onde entra | O que gere | Paperclip |
|----------|------------|------------|-----------|
| **Utilizador da empresa** | `web-next` (`/entrada` → `/`) | Caixa, títulos, RAG, tarefas **do seu tenant** | Indireto: agentes/plugins usam `tenantId` + tokens da API Fluxo nas integrações configuradas pelo admin |
| **Owner/Manager do tenant** | `web-next` + API com membership | Dados da empresa; pode convidar utilizadores (API `PUT .../memberships` como *owner*) | Configuração técnica em `/agentes` e docs de plugins |
| **Administrador da plataforma** | `admin-web` + API `is_platform_admin` | Toda a operação: tickets, auditoria, **empresas e utilizadores** via `GET/PUT /v1/platform/...`, Paperclip dispatch, custos | Orquestração E2E, IDs de agente, callbacks |

**Paperclip** não duplica a base de utilizadores do Fluxo neste desenho: o **identificador canónico** de pessoa é `users` + `memberships` na API Fluxo. O Paperclip executa **agentes** com contexto técnico (`agent_task_id`, `tenant_id` no payload, plugins `plugin-fluxo-*`). “Uma criação” do ponto de vista do produto = **um utilizador Fluxo com membership no tenant**; a “ligação” ao Paperclip é **implícita** quando o admin associa plugin/agente ao ambiente que já conhece o `tenant_id`.

## Fluxos recomendados

### A — Primeira empresa (bootstrap local / demo)

1. **Base vazia:** em **`/entrada`**, secção recolhida **Primeira instalação** → `POST /v1/auth/bootstrap-platform` cria o primeiro utilizador **admin global** com e-mail e senha (ou aplique o seed/migração que define `password_hash` para o demo).
2. **Utilizador aprovado:** login em **`/entrada`** com **e-mail + senha** (`POST /v1/auth/login`). Contas com `is_active = false` ou sem `password_hash` não entram até aprovação.
3. **Novo utilizador:** em **`/entrada` → Criar conta** → `POST /v1/auth/register` (pedido pendente); o **admin global** em **admin-web** aprova ou rejeita em **`GET/POST /v1/platform/registration-requests/...`**.
4. Cria a **empresa** (nome → slug automático) quando já autenticado; API cria `tenants` + `memberships` como `owner`.
5. No **`admin-web`**, admin configura integração Paperclip (agent UUID, dispatch, callback) para esse `tenant_id` quando necessário.

### B — Administrador cria empresa + owner (operacional)

1. Admin autenticado na API (token de plataforma) chama **`POST /v1/platform/tenants`** com `slug`, `name`, `owner_email`, `owner_full_name`.
2. Sistema cria tenant, utilizador (ou atualiza nome) e membership **owner**.
3. Owner entra em **`/entrada`** com o mesmo e-mail e senha (definida no registo aprovado ou noutro fluxo que defina `password_hash`).

### C — Owner convida colaborador

1. Owner autenticado: **`PUT /v1/tenants/{tenant_id}/memberships`** com e-mail, nome e papel (`manager` | `analyst` | `support` | `owner`).
2. Colaborador entra em **`/entrada`** com e-mail e senha (se ainda não tiver conta, pedido de cadastro + aprovação admin); vê a empresa em **`GET /v1/tenants/my`**.

### D — Admin da plataforma adiciona utilizador a qualquer empresa

1. **`GET /v1/platform/tenants`** → escolher `tenant_id`.
2. **`GET /v1/platform/tenants/{tenant_id}/memberships`** → ver equipa.
3. **`PUT /v1/platform/tenants/{tenant_id}/memberships`** (mesmo corpo que o upsert por owner) → não exige membership do admin nesse tenant.

## UI (estado atual alvo)

- **`web-next` `/entrada`:** login (e-mail + senha), **Criar conta** (fila de aprovação), criação da empresa após autenticado; URL da API em “Avançado” / bootstrap (desenvolvimento).
- **`web-next` `/` e restantes rotas (exceto `/entrada`):** exigem token no cliente (sessão após login); sem token o browser é redirecionado para `/entrada?next=…`. A API continua a ser a autoridade real.
- **`admin-web`:** cartão **Pedidos de cadastro** (aprovar/rejeitar registos de `/entrada`) e **Empresas e utilizadores (organismo)** — além do restante painel operacional/Paperclip.

## Roadmap sugerido

- Magic link / OIDC por tenant (além da senha local atual).
- Convites por e-mail com token de aceitação.
- Auditoria dedicada a alterações de membership na UI admin.

## Ficheiros relacionados

- API: `app/routers/platform_identity.py`, `app/routers/tenants.py`, `app/routers/auth.py`, `app/auth.py`
- Cliente: `apps/web-next/app/entrada/page.tsx`, `apps/web-next/features/auth/*`
- Admin: `apps/admin-web/app/page.tsx` (secção plataforma)
- Integração: `docs/integrations/paperclip-fluxo-callback.md`, `.agents/skills/fluxo-paperclip-stack`

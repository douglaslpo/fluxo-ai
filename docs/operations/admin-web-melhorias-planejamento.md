# Planejamento de melhorias — Admin Global (`apps/admin-web`)

**URL documentada:** `http://localhost:3001` (`pnpm dev:admin` → `next dev -p 3001`).  
Se usas **3010**, confirma `package.json`, variável `PORT` ou script personalizado.

---

## 1. Mapa do repositório (âncoras do estudo)

| Área | Papel em relação ao admin |
|------|---------------------------|
| **apps/admin-web** | Painel **admin global**: tickets, auditoria, tenants/membros, pedidos de cadastro, runs, KPIs, LLM fallback, playbooks, integração Paperclip (E2E). |
| **apps/web-next** | App cliente; `/agentes` espelha parte do fluxo Paperclip com presets, `paperclip.agent_id` no payload, `NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID`, parsing de erros FastAPI. |
| **apps/api-python** | FastAPI: `/v1/platform/*`, `/v1/admin/*`, agent tasks, dispatch Paperclip, callbacks, playbooks. |
| **paperclip** | Orquestração; UI Paperclip; correções recentes: `NewAgent` i18n pt-BR, `gemini_local` em `AGENT_ADAPTER_TYPES`, import skills (skills.sh / `npx skills add` parseado no servidor). |
| **services/** | Contratos e docs (ex.: `paperclip-integration/README.md`, bridge). |
| **docs/** | Blueprint, identidade/acesso, full stack, callback Paperclip, evolução de conhecimento — vários citam **admin-web** explicitamente. |
| **infra/** | Postgres, Docker, scripts de DB (idempotência runs, etc.). |
| **.agents / .cursor** | Skills e convenções para agentes Cursor; referenciados na secção “Conhecimento & agentes” do admin. |

---

## 2. O que já foi feito e alinhado (estado atual conhecido)

### Plataforma Fluxo (API + web-next)

- Dispatch Paperclip: resolução de `paperclip_agent_id` (body → `FLUXO_PAPERCLIP_AGENT_ID` → `payload.paperclip.agent_id`).
- `NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID` e mensagens de erro mais claras em `/agentes`.
- `formatApiErrorBody` para `detail` FastAPI em chamadas HTTP do web-next.

### Paperclip

- Página **Novo agente**: i18n, secção avançada recolhível, busca de skills, import compatível com skills.sh / comando `npx skills add` (interpretado na API).
- **Enum partilhado:** `gemini_local` incluído em `AGENT_ADAPTER_TYPES` (validação Zod alinhada à UI).

### Admin-web (já existente no código)

- **Grande página única** `app/page.tsx` (~1,4k linhas) com todos os fluxos operacionais.
- **Sessão partilhada** `fluxoai_last_agent_task_id` com web-next (`lib/session.ts`).
- **DESIGN-SYSTEM.md** e **AdminShell** com navegação por âncoras.
- Documentação operacional: `docs/operations/identity-access-fluxo-paperclip.md`, `fluxo-local-apps.md`, callback Paperclip, etc.

---

## 3. Lacunas e riscos (análise do admin-web)

| Tema | Situação | Risco / impacto |
|------|----------|------------------|
| **Monólito UI** | Toda a lógica e UI num só ficheiro | Difícil testar, revisar e evoluir; duplicação com web-next (`/agentes`). |
| **Navegação** | `admin-shell.tsx` não lista `#pedidos-cadastro` nem `#organismo` | Secções importantes fora do nav rápido. |
| **Paperclip no admin** | `createFluxoAgentTask` não envia `paperclip.agent_id` no payload (só `apiBase`) | “Só dispatch” sem UUID no body/env pode falhar como no web-next antes do fallback no payload. |
| **Erros API** | Respostas JSON (`detail`) mostradas como texto bruto | UX pior que web-next pós-`formatApiErrorBody`. |
| **Config** | Sem `.env.example` para `NEXT_PUBLIC_*` alinhado ao web-next | Onboarding admin inconsistente. |
| **Auth** | Token colado manualmente | Aceitável para dev; em produção exige login/OAuth ou curto prazo documentado. |
| **Porta** | Docs = 3001; utilizador mencionou 3010 | Confusão em runbooks e suporte. |

---

## 4. Plano de melhorias (fases)

### Fase A — Consistência rápida (1–2 dias)

1. ~~Atualizar **NAV** em `admin-shell.tsx`: incluir **Pedidos de cadastro** (`#pedidos-cadastro`) e **Organismo** (`#organismo`).~~ **Feito.**
2. ~~Alinhar **criação de task** com web-next: incluir `paperclip.agent_id` no payload quando o campo UUID estiver preenchido (e opcionalmente `NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID`).~~ **Feito** (`lib/env-public.ts`, `useMemo` + dispatch com ID efetivo).
3. ~~**`formatApiErrorBody`** / leitura de erros: `lib/api-error.ts` (`readApiErrorMessage`) + uso nas principais `fetch` do painel (plataforma, pedidos, painel, runs, KPIs, playbooks, tickets, Paperclip).~~ **Feito.**
4. ~~**`apps/admin-web/.env.example`**~~ **Feito.**
5. Unificar **porta** na documentação e scripts (confirmar 3001 vs 3010 num único sítio) — *pendente se o teu ambiente usa 3010.*

### Fase B — Estrutura e DX (1–2 semanas)

1. **Dividir** `page.tsx` em secções/componentes (`features/admin/connection`, `platform-tenants`, `paperclip-integration`, …) ou rotas App Router (`/admin/...`) com layout comum.
2. Extrair **cliente HTTP** tipado (base URL + Bearer) e hooks `useAdminQuery` para reduzir `fetch` repetido.
3. **Tabela reutilizável** (paginação, ordenação) para tickets, logs, runs, membros.
4. **Toasts** (alinhado ao DESIGN-SYSTEM — já sugerido) para ações sem sobrescrever sempre o `StatusBanner` global.

### Fase C — Produto e segurança (médio prazo)

1. **Login** na própria app admin contra `/v1/auth/login` com deteção de `is_platform_admin` (sem colar token), com armazenamento seguro de sessão.
2. **RBAC** explícito na UI (desativar cartões se a API devolver 403).
3. **Observabilidade**: link para health (`/health`, `/health/db`) e versão da API no header do admin.
4. **E2E** (Playwright): fluxo mínimo token → carregar tickets → criar task → dispatch (mock Paperclip opcional).

### Fase D — Alinhamento com blueprint

1. Central de **suporte/SLA** (quando API de tickets evoluir): filtros, atribuição, métricas.
2. **Webhook / falhas** (DLQ) a partir do blueprint, com atalhos no admin.
3. Manter **uma fonte de verdade** para textos de integração Paperclip (snippet cURL/JSON) — evitar drift entre admin-web e web-next (componente ou doc gerado).

---

## 5. Definição de pronto (admin)

- [ ] Navegação cobre todas as secções com `id` público.
- [ ] Integração Paperclip: task criada com `paperclip.agent_id` quando configurado; erros de API legíveis.
- [ ] Documentação: porta, env vars e fluxo admin atualizados em `docs/operations/`.
- [ ] Typecheck + build `admin-web` sem erros.
- [ ] (Opcional Fase B+) Cobertura mínima de testes ou E2E do caminho crítico.

---

## 6. Referências cruzadas

- `BLUEPRINT-PLATAFORMA-FLUXO-AI.md` — visão produto.
- `docs/operations/identity-access-fluxo-paperclip.md` — papéis e admin.
- `docs/integrations/paperclip-fluxo-callback.md` — callback e snippets.
- `apps/admin-web/docs/DESIGN-SYSTEM.md` — UI.
- `services/paperclip-integration/README.md` — variáveis `FLUXO_PAPERCLIP_*`.

---

*Documento gerado para consolidar estudo do repositório e priorizar melhorias no painel administrativo; atualizar conforme fases forem concluídas.*

# Dashboard da página inicial — planeamento UX (inspirado em funil de vendas, contexto caixa)

Referência visual: painéis tipo “funil” com etapas claras, KPIs em fila e cartão de síntese (ex.: dashboards comerciais). **No Fluxo AI o equivalente não é lead→venda**, e sim **leitura da liquidez** em passos que um utilizador leigo consegue seguir.

## Objetivos

1. **Verificar dados em segundos** — saldo, títulos, horizonte, sem abrir vários sítios.
2. **Orientar o próximo clique** — cada etapa liga a uma secção da mesma página (`#caixa`, `#ar-ap`, `#projecao`).
3. **Reduzir medo técnico** — linguagem de negócio; notas curtas sobre limites dos indicadores.
4. **Respeitar multi-tenant** — todos os números vêm de `GET .../tenants/{tenant_id}/...` com JWT; só membros do tenant veem esse tenant.

## Fluxo de entrada (dados na plataforma)

| Ordem | Ação | Onde |
|------:|------|------|
| 1 | Autenticação (e-mail / futuro SSO) | `POST /v1/auth/login` |
| 2 | Associação a empresa(s) | `memberships`; UI: criar tenant ou convite (roadmap) |
| 3 | Livro de caixa | Lançamentos inflow/outflow |
| 4 | Títulos AR/AP | Abertos / liquidados |
| 5 | Documentos (opcional) | RAG / assistente |
| 6 | Conciliação (opcional) | Extrato vs livro |

Sem lançamentos, o painel ainda pode mostrar zeros e convidar a preencher — o **placeholder** (sem tenant) explica o que vai aparecer.

## Fluxo de análise (leitura)

1. **Painel resumido** (4 etapas + KPIs) — `HomeLiquidityDashboard` na `web-next`.
2. **Detalhe** — cartões por secção na mesma página.
3. **Profundidade com IA** — rotas `/fluxo-real-ia`, `/fluxo-projetado-ia` e `/agentes` para handoff técnico.

### Regras de interpretação (implementação atual)

- **Saldo do caixa:** soma histórica de entradas − saídas no livro (igual agregado da projeção).
- **A receber / A pagar (abertos):** totais e contagens de títulos em aberto.
- **Indicativo 30 dias:** `indicative_net_with_horizon` da API — heurística documentada em `cash_projection_compute.py`; **não** é previsão garantida.
- **Semáforo de “saúde”** (`calm` / `watch` / `tight`): baseado no indicativo vs. vencimentos a pagar no horizonte — **simplificado para UX**; ajustar thresholds com produto após testes com clientes.

## Multi-tenant vs administrador da plataforma

| Perfil | Onde trabalha | Dados |
|--------|----------------|-------|
| Utilizador de empresa X | `web-next` (e API com `tenant_id` da sessão) | Só tenants em que tem `membership`. Não há lista “todas as empresas” na app cliente. |
| Utilizador de empresa Y | Idem | Isolamento por `tenant_id` na API (`require_tenant_action`, queries com filtro). |
| **Admin da plataforma** (`is_platform_admin`) | `admin-web` + rotas `/v1/platform/...` | Opera **todo o organismo**: tenants, tickets, auditoria, custos de agentes, webhooks, etc. **Não** misturar este papel com a home leiga — evitar expor operação global na mesma UI que o gestor de uma padaria. |

O primeiro utilizador criado numa base “vazia” ganha `is_platform_admin` (ver `auth.py`) para bootstrap; em produção o modelo ideal é IAM explícito e separação clara **app cliente** vs **admin global**.

## Ficheiros relacionados

- UI: `apps/web-next/features/dashboard/HomeLiquidityDashboard.tsx`, impressão: `lib/fluxo-print-summary.ts`, `app/globals.css` (`fluxo-print-summary`)
- Formato: `apps/web-next/lib/format-brl.ts`
- API agregada: `GET /v1/tenants/{id}/cash-projection`
- Regra de produto multi-tenant: `.cursor/rules/projeto-fluxo-ai.mdc`, `docs/architecture/agent-knowledge-platform-evolution.md`

## Incrementos recentes

- **Empresa no header:** `FluxoHomeShell` com `headerAside` — lista `GET /v1/tenants/my`; se há mais de uma, mostra `<select>`; senão só o nome. Sessão: `sessionStorage` (`fluxoai_tenant_id`).
- **Tooltips nos KPIs:** componente `InfoTip` (`components/ui/info-tip.tsx`) — botão “i” com texto em linguagem simples.
- **Âncora** `#painel-liquidez` + atalho **Resumo** no menu da home.
- **Comparar com cenário salvo:** no painel, lista `GET .../forecasts`, seleção de um snapshot e `GET .../forecasts/{id}`; mostra indicativo e saldo atuais vs. foto, com variação assinada e aviso se o horizonte (dias) mudou. Cliente: `getCashForecast` em `lib/domain/forecasts/client.ts`.
- **Imprimir / PDF:** botão no painel chama `triggerPrintLiquiditySummary()` (`lib/fluxo-print-summary.ts`), classe `fluxo-print-summary` em `body` + `window.print()`; CSS em `app/globals.css` limita a folha ao `#painel-liquidez`. No navegador usar **Guardar como PDF**. Cabeçalho só na folha: marca, empresa, `as_of` e aviso legal curto.

## Próximos incrementos sugeridos

- Export PNG do painel (ex.: `html2canvas`) se quiser imagem sem passar pelo diálogo de impressão.

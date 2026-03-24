# Assistente de integrações — `/agentes` (web-next)

Guia passo a passo (utilizador + agente Paperclip “Assistente Fluxo integrado”): [`guia-uso-agente-fluxo-paperclip.md`](./guia-uso-agente-fluxo-paperclip.md).

## Visão por acesso de utilizador

- A app cliente usa **`RequireAuth`**: quem chega a `/agentes` **já tem token** em `sessionStorage` (o mesmo da home, caixa e copiloto).
- **Tenant ativo** é o de `fluxoai_tenant_id`, alinhado ao resto do produto; a página **carrega `GET /v1/tenants/my` automaticamente** após detectar sessão.
- **Não é obrigatório** repetir login na vista principal — o formulário de e-mail/senha ficou em **“Avançado: URL da API e novo login”** (sessão expirada, outro servidor, demos).

## Passos do fluxo (simplificados)

| Passo | O quê | Ainda necessário? |
|-------|--------|-------------------|
| 1 | Sessão + empresa | Sim — consolidado num único cartão; empresas com refresh automático + botão “Recarregar”. |
| 2 | Tipo de tarefa | Sim — **presets** alinhados aos `PLAYBOOK_PRESETS` da API (copiloto realizado/projetado, liquidez, conciliação, demo legado). |
| 3 | Criar + dispatch Paperclip | Sim — botão principal **“Criar tarefa e enviar ao Paperclip”**; também “Só criar” e “Só enviar”. |
| — | Callback / cURL / JSON plugin | Opcional — apenas para quem configura o Paperclip à mão; **recolhido** em “Avançado”. |

O antigo “Passo 4” visível no cabeçalho foi **fundido** na mensagem “Callback… em Avançado” para reduzir ruído para o utilizador final.

## Presets (`lib/domain/agents/integration-presets.ts`)

- `receivables-followup` / `payables-optimization` — presets operacionais de AR/AP alinhados à API.
- `cashflow-realized-ai` / `cashflow-projected-ai` — mesmo contrato que `/fluxo-real-ia` e `/fluxo-projetado-ia`.
- `liquidity-forecast-review`, `bank-reconciliation-assist`, `cashflow-review`.
- **Personalizado** — expõe `agent_key` e `task_type` editáveis.

Cada criação envia `retrieval_query` e `micro_area` coerentes com o preset (como na API Python).

## Ligações com o copiloto

- `?task=` na URL e `fluxoai_last_agent_task_id` continuam a pré-preencher o ID.
- `fluxoai_paperclip_agent_id` é reutilizado entre **copiloto** e **integrações** (“Guardar ID no navegador”).

## Implementação

- `apps/web-next/app/agentes/page.tsx`
- Cliente HTTP: `createAgentTask`, `dispatchAgentTask` em `lib/domain/agents/client.ts`

## Histórico

- Antes: quatro passos numerados, login sempre visível, “Carregar empresas” manual obrigatório, agente/tarefa só texto livre.
- Agora: três passos conceituais, presets, fluxo feliz num clique, técnico recolhido.

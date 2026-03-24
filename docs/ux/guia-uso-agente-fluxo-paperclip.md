# Guia: usar Fluxo AI com o agente Paperclip “Assistente Fluxo integrado”

Este guia explica como **ligar a aplicação Fluxo AI** à **instância Paperclip** e como usar o agente criado para acompanhar tarefas de automação e integração.

## Pré-requisitos

1. **API Fluxo** a correr (ex.: `http://localhost:8000`).
2. **Paperclip** a correr (ex.: API em `http://127.0.0.1:3100`; o dispatch da API Fluxo costuma usar `http://127.0.0.1:3101/api` — ajuste o `.env` da API Python conforme o seu ambiente).
3. Conta no Fluxo com **tenant** (após login, `GET /v1/tenants/my` deve devolver empresas).
4. No Paperclip: pelo menos **uma empresa** e o agente **“Assistente Fluxo integrado”** (criado pelo seed ou manualmente — ver abaixo).

## 1. Obter o ID do agente no Paperclip

1. Abra a **UI do Paperclip** (ex.: `http://localhost:5173` se for o Vite padrão).
2. Entre na **empresa** e abra a lista de **agentes**.
3. Localize **“Assistente Fluxo integrado”** e copie o **UUID** do agente.

Guarde esse UUID de uma destas formas:

- Na **API Python**: `FLUXO_PAPERCLIP_AGENT_ID=<uuid>` no `apps/api-python/.env`, **ou**
- Só no **navegador**: na página **`/agentes`** do Fluxo, use **“Guardar ID no navegador”** (persiste `fluxoai_paperclip_agent_id` em `sessionStorage`).

Assim o **dispatch** (`POST .../dispatch`) sabe qual agente Paperclip acordar.

## 2. Painel no início (novo)

Na **home** (`/`), logo abaixo do cabeçalho **Painel do negócio**, existe o cartão **«Automação e IA — Tarefas e resultados no Fluxo»**:

- Lista as **últimas tarefas** criadas para o tenant (tipo, estado, custo acumulado).
- Lista os **últimos runs** devolvidos à API (resumo do campo `output` quando o callback grava o resultado).
- Atalhos: **Integrações + Paperclip**, **Caixa + IA**, **Projeção + IA**.
- **Atualizar lista** recarrega só este bloco; o botão **Atualizar** do resumo de liquidez também atualiza este bloco.

Se aparecer a mensagem de permissão, o utilizador precisa da ação **`agents:manage`** na empresa.

## 3. Usar a página `/agentes` no Fluxo AI

1. Faça **login** na app cliente (`/entrada` ou fluxo habitual).
2. Abra **`/agentes`**.
3. **Passo 1 — Sessão e empresa**  
   - Confirme que o **tenant** correto está selecionado (a lista vem de `GET /v1/tenants/my`).  
   - Se algo falhar, expanda **Avançado** e confira URL da API + login.
4. **Passo 2 — Tipo de tarefa**  
   - Escolha um **preset** (ex.: *Copiloto — caixa realizado (IA)*) ou **Personalizado** e preencha `agent_key` / `task_type` se souber os valores da API.
5. **Passo 3 — Criar e Paperclip**  
   - Clique em **“Criar tarefa e enviar ao Paperclip”**.  
   - Isto cria a task na API Fluxo e chama o **dispatch** para o Paperclip com o **ID do agente** que guardou.

Mensagens de sucesso devem indicar **task** criada e **Paperclip** contactado. O **último ID de tarefa** pode ficar guardado para repetir envios ou depuração.

## 4. O que o agente Paperclip faz neste fluxo

O agente **“Assistente Fluxo integrado”** usa as instruções em  
`.agents/skills/fluxo-app-paperclip-guide/SKILL.md`: ajuda a interpretar o contexto da tarefa (tenant, tipo, RAG) e a orientar para **callbacks**, **plugins** e **próximos passos** no repositório, alinhado à documentação em `docs/ux/` e `docs/integrations/`.

Para **runs** reportarem de volta à API Fluxo, configure o plugin **Fluxo AI bridge** no Paperclip e a **chave de callback** na API — ver `docs/integrations/paperclip-fluxo-callback.md`.

## 5. Rotas relacionadas no produto

| Rota | Função |
|------|--------|
| `/agentes` | Integração técnica: tarefa + dispatch |
| `/fluxo-real-ia` | Copiloto e hub de extensões (caixa realizado + IA) |
| `/fluxo-projetado-ia` | Copiloto de projeção |
| `apps/admin-web` | Admin plataforma (integração Paperclip, E2E) |

## 6. Criar o agente se ainda não existir

Na raiz do repositório, com Paperclip em **local_trusted**:

```bash
node scripts/paperclip-seed-fluxo-agents.mjs
```

O manifesto inclui o agente com `fluxoAgentKey: fluxo-app-paperclip-guide`. Se já existir um agente com o mesmo nome ou chave, o script **não duplica**.

**Depois do seed:** no Paperclip, abra o agente → **adapter Cursor** → corra **`agent login`** no terminal como o mesmo utilizador que inicia o Paperclip (uso normal na máquina com a IDE); **test now**. `CURSOR_API_KEY` é opcional (cenários headless).

## Referências

- `docs/ux/integracoes-agentes-assistente.md`
- `services/paperclip-integration/README.md`
- `.agents/skills/fluxo-app-paperclip-guide/SKILL.md`

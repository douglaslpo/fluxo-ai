# Conhecimento dos agentes: isolamento por tenant, admin e evolução contínua

Este documento alinha **produto**, **privacidade** e **implementação atual** do Fluxo AI com **Paperclip**, de forma **generalista** (qualquer segmento de cliente).

## Princípios

1. **Um tenant = um silo de dados financeiros e documentais**  
   Documentos indexados (RAG), tarefas de agente (`agent_tasks`), runs e callbacks referem-se **sempre** a um `tenant_id`. Não há, no desenho atual, fusão automática de conteúdo identificável entre empresas.

2. **“Aprender com cada utilizador” no produto atual**  
   No estado da plataforma descrita neste repositório, o equivalente operacional a “reforço por utilizador/empresa” é:
   - **Mais documentos e transações corretas** por tenant → melhor **retrieval** e contexto nas tarefas.
   - **Playbooks** por tenant (a partir de **presets** globais) → instruções e `payload_template` alinhados ao negócio.
   - **Feedback humano** (aceitar/rejeitar sugestões, corrigir categorias, conciliar manualmente) → dados de treino **implícitos** para o futuro, hoje refletidos sobretudo em **estado persistido** (lançamentos, matches), não em um motor de RL global.

3. **O que não prometemos sem engenharia adicional**  
   **Modelos treinados por gradiente** por tenant, **memória conversacional infinita** sem política de retenção, ou **partilha de embeddings entre clientes** exigem decisões explícitas (legal, segurança, custo). Até lá, a narrativa correta é: **IA contextualizada por dados e documentos da própria empresa**, com **auditoria** e **controlo administrativo**.

## Camadas de conhecimento

| Camada | Onde vive | Quem acede | Notas |
|--------|-----------|------------|--------|
| **Global / plataforma** | Presets em `PLAYBOOK_PRESETS`, skills `.cursor` / `.agents`, docs `docs/`, plugins Paperclip | Eng + admin plataforma | Evolução via PRs, versionamento de presets, changelog. |
| **Por tenant** | `documents` + chunks RAG, `agent_tasks`, AR/AP, caixa, projeções, playbooks criados a partir de preset | Utilizadores do tenant + agentes com JWT desse tenant | “Reserva de conhecimento” **do cliente** = corpus + histórico operacional. |
| **Orquestração (Paperclip)** | Agentes, sessões, tools, runs no **banco Paperclip** | Operadores Paperclip + callbacks Fluxo | Não substitui o isolamento Fluxo; o handoff carrega `fluxoAi.tenantId` para tools que chamam a API Fluxo. |

## Papel do **admin global** (app `admin-web`)

Funções **já suportadas** ou **recomendadas** alinhadas a “reserva de conhecimento e melhoria contínua”:

- **Presets de playbook** — lista e “criar playbook” por tenant (espelho dos modelos genéricos da API).
- **Playbooks** — inspeção/evolução por tenant após criação.
- **Runs / auditoria / KPIs** — visão de custo, falhas e padrões de uso **por tenant** (métricas agregadas, sem expor conteúdo sensível nas mensagens de log).
- **Integração Paperclip** — E2E task, dispatch, snippets de callback e plugin JSON.

**Melhoria contínua (processo):**

1. Analisar runs com falha e tarefas repetidas (admin + logs).
2. Ajustar **presets** na API (`agents.py`) e documentação; publicar novos **plugins** ou versões.
3. Opcional: exportar **templates** de playbook aprovados no admin para novos tenants (script ou UI futura).

## Criação de agentes no Paperclip (visão geral)

Paperclip trata **agentes** como entidades com papel, adaptador, permissões e orquestração de **wakeup**. Para suportar a aplicação Fluxo:

1. Criar **agente** no Paperclip com as **tools** necessárias (bridge Fluxo, leitura tesouraria, conciliação, etc.).
2. Ligar **plugin instances** com config (`fluxoApiBase`, `callbackApiKey`, `bearerToken` onde aplicável).
3. Na API Fluxo, definir **`FLUXO_PAPERCLIP_AGENT_ID`** (e JWT) para o **dispatch** popular `payload.fluxoAi` (`taskId`, `tenantId`, `agentKey`, `taskType`).
4. Presets Fluxo (`cashflow-realized-ai`, `liquidity-forecast-review`, …) documentam **APIs sugeridas**; o modelo + tools no Paperclip materializam essas leituras.

Detalhes técnicos: `services/paperclip-integration/README.md`, `docs/integrations/paperclip-fluxo-read-apis.md`, skills `paperclip-bootstrap-br`, `paperclip-consumo-integracao`, `treasury-ai-copilot-fluxo`.

## Roadmap conceitual (reforço e conhecimento central)

Implementações futuras **possíveis**, sujeitas a ADR e compliance:

- **Memória estruturada por tenant** (resumos aprovados pelo utilizador, política de TTL).
- **Filas de “feedback”** (aceite/rejeição de sugestão IA) para retreino ou ajuste de prompts **somente dentro do tenant**.
- **Painel admin**: agregados **anonimizados** (taxa de sucesso por `task_type`, latência) **sem** texto de documentos cruzados entre clientes.
- **Versionamento de prompts** playbooks + rollback.

## Ver também

- ADR `docs/adr/0002-modulos-dominio-fluxo-caixa.md`
- `docs/fluxo-de-caixa/evolucao-do-conhecimento.md`
- `.cursor/rules/projeto-fluxo-ai.mdc`

# `/fluxo-real-ia` — melhorias de gestão, iteração e uso

## Objetivos de UX (leigos)

1. **Ordem clara:** sessão → dados → copiloto → integrações.
2. **Jargão opcional:** identificadores de agente e endpoints recolhidos em “detalhes técnicos”.
3. **Suporte acionável:** lista do que pedir ao cliente antes de escalar (API, tenant, task id).
4. **Feedback de produto:** pesquisa multi-caixa com exportação JSON sem backend (privacidade local).

## O que foi entregue (baseline)

- Hub `FluxoRealIaExtensionsHub`: passos simples, automações (checklist), pesquisa, cartão de suporte.
- `TreasuryAiFlowPage` com `extensionsHub` ativo só em `/fluxo-real-ia`.
- `TreasuryAiCopilotPanel` com `audience="lay"` nesse contexto.

## Métricas sugeridas (quando houver telemetria)

- Taxa de tarefas criadas **com** retrieval RAG prévio vs sem.
- Tempo médio até primeiro `dispatch` bem-sucedido (Paperclip).
- Abandono na secção “Sessão” (falta de tenant).

## Backlog de iteração

| Prioridade | Ideia | Notas |
|------------|--------|--------|
| P1 | Lembrar último tenant na mensagem de estado | Já parcialmente em `sessionStorage` |
| P1 | Link direto “Continuar em Integrações” com `lastTaskId` | **Feito:** banner no hub, link no copiloto com `?task=`, `/agentes` lê query e grava sessão |
| P2 | Enviar pesquisa para endpoint opcional (opt-in) | Respeitar LGPD; hoje só exportação |
| P2 | Tour guiado (1ª visita) | `localStorage` flag `fluxo_real_ia_tour_done` |
| P3 | Vídeo curto embutido (YouTube privado) | Conteúdo editorial |

## Gestão de releases

- Alterações de copy na hub: revisão conjunta **produto + suporte**.
- Alterações em `task_type` / presets: **versionar** em `agente-treasury-ai-copilot.md` + teste smoke Paperclip.

## Ficheiros

- `apps/web-next/app/fluxo-real-ia/page.tsx`
- `apps/web-next/features/treasury-ai/TreasuryAiFlowPage.tsx`
- `apps/web-next/features/treasury-ai/FluxoRealIaExtensionsHub.tsx`
- `apps/web-next/features/treasury-ai/TreasuryAiCopilotPanel.tsx`

## Documentação relacionada

- [multi-caixa-gestao-e-pesquisa.md](../research/multi-caixa-gestao-e-pesquisa.md)
- [paperclip-fluxo-real-ia-agentes.md](../integrations/paperclip-fluxo-real-ia-agentes.md)

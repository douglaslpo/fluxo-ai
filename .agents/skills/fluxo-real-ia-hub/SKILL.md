---
name: fluxo-real-ia-hub
description: Hub da rota /fluxo-real-ia — extensões, pesquisa multi-caixa, copy para leigos e documentação Paperclip. Use ao evoluir TreasuryAiFlowPage, suporte ou agentes tesouraria.
---

# Hub `/fluxo-real-ia`

## Quando usar

- Alterar **passos leigos**, checklist de automação ou **pesquisa multi-caixa**.
- Explicar a **ponte Paperclip** a partir da UI cliente.
- Planejar **multi-caixa** sem quebrar isolamento por `tenant_id`.

## Fontes

1. `apps/web-next/features/treasury-ai/FluxoRealIaExtensionsHub.tsx` — UI do hub.
2. `apps/web-next/features/treasury-ai/TreasuryAiFlowPage.tsx` — prop `extensionsHub`.
3. `docs/product/fluxo-real-ia-melhorias-iteracao.md` — iteração e backlog.
4. `docs/research/multi-caixa-gestao-e-pesquisa.md` — modelo mental e roadmap.
5. `docs/integrations/paperclip-fluxo-real-ia-agentes.md` — conhecimento para agentes.
6. `paperclip/FLUXO_BR_INTEGRACAO.md` — ponte para clones só Paperclip.

## Fluxo Integrações

- Após **Preparar tarefa**, usar `/agentes?task={uuid}` (link no hub e no painel do copiloto) para pré-preencher o passo de dispatch.

## Regras

- Não prometer **execução automática** sem `dispatch` e plugins configurados.
- Pesquisa: dados **locais** até exportação JSON; não enviar PII sem consentimento explícito.
- Skills relacionadas: `treasury-ai-copilot-fluxo`, `fluxo-paperclip-stack`, `modulos-fluxo-caixa-plataforma`.

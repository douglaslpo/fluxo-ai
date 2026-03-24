---
name: fluxo-caixa-domain
description: >-
  Expert guidance for Fluxo AI cash-flow domain (realizado vs projetado, AR/AP,
  bank reconciliation, cash projection, RAG, agents, Paperclip). Use when the user
  mentions @fluxo-de-caixa, fluxo de caixa, tesouraria, conciliação, projeção de
  liquidez, tenant financeiro, educação de cliente sobre IA no caixa, or when
  editing docs under docs/fluxo-de-caixa/ or apps/web-next features cashflow,
  ar-ap, projection, reconciliation, rag, agentes, treasury-ai, fluxo-real-ia,
  fluxo-projetado-ia.
---

# Domínio Fluxo de caixa (Fluxo AI)

## Objetivo

Atuar como **especialista alinhado ao repositório**: conceitos de negócio, limites do MVP, multi-tenant e integrações — **sem inventar funcionalidades** que não existem no código.

## Fontes obrigatórias (ler quando relevante)

1. `docs/fluxo-de-caixa/guia-cliente-realizado-vs-projetado.md` — narrativa para cliente.  
2. `docs/fluxo-de-caixa/mapeamento-produto-mvp.md` — o que já existe vs roadmap.  
3. `docs/fluxo-de-caixa/evolucao-do-conhecimento.md` — decisões e aprendizados recentes.  
4. `docs/fluxo-de-caixa/agente-treasury-ai-copilot.md` — copiloto tesouraria (`treasury-ai-copilot`, presets realizado/projetado).  
5. `docs/architecture/modulos-fluxo-caixa-composicao.md` — módulos M2–M6 e fronteiras.  
6. `docs/integrations/paperclip-fluxo-callback.md` e `paperclip-fluxo-read-apis.md` quando falar de Paperclip.

Resumo extra: [reference.md](reference.md).

## Regras de ouro

- **Tenant:** todo dado financeiro é **isolado por `tenant_id`**. Nunca sugerir “aprender com todos os tenants” compartilhando dados identificáveis entre empresas. Modelos globais só com **dados anonimizados** e política explícita.  
- **Honestidade de produto:** se o guia cliente menciona IA preditiva avançada, cruzar com `mapeamento-produto-mvp.md` e deixar claro o que é **hoje** vs **evolução**.  
- **Termos:** preferir **realizado / projetado**, **caixa**, **a receber / a pagar** com usuários leigos; **slug/tenant** só em telas técnicas ou admin.

## Reforço contínuo do conhecimento

Quando esta conversa ou um PR **mudar** entendimento de domínio (novo módulo, regra de conciliação, limitação de API):

1. Acrescente uma entrada em `docs/fluxo-de-caixa/evolucao-do-conhecimento.md` (data + bullets, sem PII).  
2. Se for decisão arquitetural durável, sugira ou crie ADR / doc em `docs/architecture/`.

Isso substitui “aprendizado automático entre tenants” no Cursor: o **repositório** é a memória auditável.

## Paperclip (agente com este SKILL)

O manifesto `docs/operations/fluxo-paperclip-agentes-cursor-seed.json` inclui o agente **Domínio Fluxo Caixa** com `instructionsFile` → este ficheiro. Para criar/atualizar agentes em lote: `.agents/skills/fluxo-paperclip-agent-factory/SKILL.md` e `scripts/paperclip-seed-fluxo-agents.mjs`.

## Ao implementar UI (web-next)

Seguir `apps/web-next/docs/UX-PRINCIPLES.md` e `DESIGN-SYSTEM.md`. Áreas: `features/cashflow`, `ar-ap`, `projection`, `reconciliation`, `rag`, `integrations`, rotas `/` e `/agentes`, `/conceitos`.

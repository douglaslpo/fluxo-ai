# Fluxo de caixa — conhecimento de produto (Fluxo AI)

Material para **clientes**, **produto** e **agentes de IA** no repositório. Complementa `docs/architecture/modulos-fluxo-caixa-composicao.md` (visão técnica de módulos).

| Documento | Público | Conteúdo |
|-----------|---------|----------|
| [guia-cliente-realizado-vs-projetado.md](./guia-cliente-realizado-vs-projetado.md) | Cliente / vendas / UX | Conceitos de **realizado** vs **projetado**, papel da IA, exemplos, como começar — **adaptado ao Fluxo AI** |
| [mapeamento-produto-mvp.md](./mapeamento-produto-mvp.md) | Eng / produto | O que o **MVP** já cobre vs **roadmap** |
| [evolucao-do-conhecimento.md](./evolucao-do-conhecimento.md) | Equipe + skill | Registro vivo de decisões e aprendizados (multi-tenant, contextos) |
| [agente-treasury-ai-copilot.md](./agente-treasury-ai-copilot.md) | Eng / integração | Agente **`treasury-ai-copilot`**, task types, presets e APIs sugeridas (realizado × projetado + IA) |
| [../research/multi-caixa-gestao-e-pesquisa.md](../research/multi-caixa-gestao-e-pesquisa.md) | Produto / pesquisa | Multi-caixa, modelo mental, implicações para agentes |
| [../integrations/paperclip-fluxo-real-ia-agentes.md](../integrations/paperclip-fluxo-real-ia-agentes.md) | Eng Paperclip | Conhecimento para extensões e agentes na rota `/fluxo-real-ia` |
| [../product/fluxo-real-ia-melhorias-iteracao.md](../product/fluxo-real-ia-melhorias-iteracao.md) | Produto | Iteração da página, métricas sugeridas, backlog |

**UI pública resumida:** `apps/web-next/app/conceitos/page.tsx` (rota `/conceitos`). **Telas copiloto:** `/fluxo-real-ia` (com **hub** de extensões e pesquisa), `/fluxo-projetado-ia`. **Integrações (Paperclip):** `/agentes` — ver [../ux/integracoes-agentes-assistente.md](../ux/integracoes-agentes-assistente.md).

**Skill Cursor:** `.cursor/skills/fluxo-caixa-domain/` — instrui o agente a usar estes documentos e a **atualizar** `evolucao-do-conhecimento.md` quando surgirem novos padrões.

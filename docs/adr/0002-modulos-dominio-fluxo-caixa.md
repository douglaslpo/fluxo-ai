# ADR 0002 — Módulos de domínio (fluxo de caixa e composição)

## Status

Proposto (documento vivo). **Implementado no repo:** Fases A–D (outbox + Redis + webhook + **007** + **API** de falhas tenant/platform); conciliação com **combo** (`match-combo-candidates`) e pg_trgm — ver `conciliacao-bancaria-mvp.md`. Evolução: match transacional N→1, plugin dedicado, reprocessamento de webhooks.

## Contexto

O produto combina **fluxo de caixa**, **documentos/RAG**, **agentes** e **Paperclip**. Sem fronteiras claras, o risco é misturar SQL, UI e integrações, dificultando evolução (AR/AP, conciliação, projeções).

## Decisão

1. Tratar **fluxo de caixa** e adjacentes como **módulos com bounded context**, comunicando-se por **APIs REST** (`/v1/...`) e, no futuro opcional, filas/eventos.
2. Manter **Paperclip** como orquestrador externo; **nunca** acesso direto ao banco da Fluxo a partir do Paperclip.
3. Novas entidades do blueprint (`receivables`, `payables`, `forecasts`) entram com **migrações dedicadas** e **routers dedicados**, integrando-se ao caixa por **contrato explícito** (FK ou serviço), não por acoplamento incidental.
4. O frontend **compõe** módulos em páginas, mas o **código** deve seguir pastas/clientes por domínio (evolução incremental).

## Consequências

- Mais arquivos e convenções a manter; ganho de clareza e paralelização de times.
- O plano detalhado e diagramas ficam em `docs/architecture/modulos-fluxo-caixa-composicao.md`.

## Relacionado

- [ADR 0001](./0001-monorepo-e-stack-base.md)

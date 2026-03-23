# Arquitetura — documentação

| Documento | Descrição |
|-----------|-----------|
| [modulos-fluxo-caixa-composicao.md](./modulos-fluxo-caixa-composicao.md) | **Plano modular**: domínio de fluxo de caixa, fronteiras, contratos entre partes, fases e gap (o que existe vs blueprint). |
| [vocabulario-micro-area-categoria.md](./vocabulario-micro-area-categoria.md) | Convenções para `micro_area` e `category` até existir config por tenant. |
| [domain-outbox.md](./domain-outbox.md) | Fila **domain_outbox** (Fase D), eventos emitidos e consumo no worker. |
| [conciliacao-bancaria-mvp.md](./conciliacao-bancaria-mvp.md) | Linhas de extrato + match com caixa (migração 006). |

Relacionado: [ADR 0001](../adr/0001-monorepo-e-stack-base.md), [ADR 0002](../adr/0002-modulos-dominio-fluxo-caixa.md).

Operação local (Windows): [fluxo-local-windows.md](../operations/fluxo-local-windows.md), [fluxo-local-apps.md](../operations/fluxo-local-apps.md) (subir API + frontends com BD já local).

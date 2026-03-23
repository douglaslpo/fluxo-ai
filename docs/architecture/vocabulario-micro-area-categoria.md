# Vocabulário: `micro_area` e `category` (Fase A)

Objetivo: evitar strings mágicas espalhadas e preparar **configuração por tenant** sem mudar o MVP atual.

## Estado atual

| Campo | Onde aparece | Observação |
|-------|----------------|------------|
| `category` | `cash_transactions.category`, UI exemplo `"venda"` | Texto livre na API; sem validação de enum |
| `micro_area` | RAG (`retrieve`, documentos), payload de `agents/tasks` | Texto livre; filtra chunks e contexto do handoff |

## Diretriz

1. **Curto prazo:** documentar convenções neste arquivo e nos clientes `lib/domain/*` (comentários JSDoc quando útil).
2. **Médio prazo:** tabela `tenant_settings` ou JSON em `tenants.settings` com listas permitidas + padrão por nicho.
3. **Agentes / Paperclip:** `payload.domain` (ex.: `"cashflow"`) + `micro_area` alinhados ao vocabulário do tenant reduzem alucinação de roteamento.

## Exemplos sugeridos (não normativos até existir config)

**`micro_area` (ilustrativo):** `financeiro`, `fiscal`, `rh`, `contratos`  
**`category` (caixa):** `venda`, `servico`, `fornecedor`, `imposto`, `transferencia`

## Referências

- Plano modular: [modulos-fluxo-caixa-composicao.md](./modulos-fluxo-caixa-composicao.md) — Fase A, item 3  
- ADR: [0002-modulos-dominio-fluxo-caixa.md](../adr/0002-modulos-dominio-fluxo-caixa.md)

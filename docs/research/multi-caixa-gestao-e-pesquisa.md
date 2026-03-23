# Pesquisa e diretrizes: multi-caixa (vários PDVs / lojas)

**Objetivo:** orientar produto, dados e agentes Paperclip quando o cliente opera **mais do que um ponto físico ou conta** ligada ao mesmo negócio.

## Estado atual do MVP (Fluxo AI)

- **Um livro de caixa por tenant** (`cash_transactions` escopo `tenant_id`).
- Conciliação e resumo financeiro seguem o mesmo isolamento.
- **Não há** entidade “caixa 2 / loja B” no core; distinções futuras tendem a ser **vários tenants**, **etiquetas/categorias**, ou **contas bancárias** (evolução de modelo).

## O que aprendemos com operações reais (síntese)

| Cenário | Necessidade típica | Direção de produto |
|--------|---------------------|---------------------|
| Rede com filiais autónomas | Fecho e extrato **por loja**; permissões por unidade | **Tenants separados** ou RBAC por “unidade” (futuro) |
| Uma empresa, vários PDVs | Um saldo consolidado + **rateio** por canal | **Categorias / centros de custo** + relatórios; possível “sub-ledger” |
| Cofre + banco + maquininha | Vários extratos, um razão | **Conciliação multi-linha** + políticas de agrupamento |
| Franquia | Mistura de marca e dono local | **Tenant por franqueado**; conhecimento RAG **sempre** por tenant |

## Perguntas da pesquisa in-app (`/fluxo-real-ia`)

A UI guarda respostas em `localStorage` (chave `fluxoai_multi_caixa_survey_v1`) e permite **exportar JSON** para a equipa. Perguntas alinhadas a:

1. Quantos pontos acompanhar separadamente.
2. Preferência de extrato (consolidado vs por loja).
3. Modelo mental: uma empresa, várias empresas no sistema, ou etiquetas.
4. Texto livre: rotina de fecho e pedidos de funcionalidade.

## Implicações para agentes (Paperclip)

- Tools de leitura devem continuar a receber **`tenant_id`** explícito; nunca inferir “todas as lojas”.
- Playbooks podem, no futuro, incluir **lista de tenants filhos** só se existir contrato de hierarquia na API.
- Respostas da IA devem **declarar o âmbito** (“dados do tenant X”) para auditoria.

## Próximos passos sugeridos (roadmap)

1. Validar exportações JSON da pesquisa com 5–10 clientes piloto.
2. ADR quando existir **primeira** feature nativa “multi-caixa” (ex.: `cash_register_id` ou `location_tag`).
3. Atualizar `docs/fluxo-de-caixa/evolucao-do-conhecimento.md` com decisões.

## Ligações

- UI: `apps/web-next/features/treasury-ai/FluxoRealIaExtensionsHub.tsx`
- Integração agentes: [paperclip-fluxo-real-ia-agentes.md](../integrations/paperclip-fluxo-real-ia-agentes.md)
- Produto / iteração: [fluxo-real-ia-melhorias-iteracao.md](../product/fluxo-real-ia-melhorias-iteracao.md)

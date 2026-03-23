# Guia para clientes: fluxo de caixa realizado × projetado e papel da IA

Texto de referência para comunicação com gestores e equipes financeiras, **alinhado ao produto Fluxo AI** (multi-tenant, caixa, AR/AP, projeção, conciliação, assistente e integração com agentes/Paperclip).

> **Nota honesta:** hoje a plataforma entrega **bases sólidas** (livro de caixa, títulos, projeção indicativa, conciliação assistida, RAG e tarefas de agente). Recursos descritos como “IA preditiva avançada” ou “ML em tempo real com ERP” aparecem como **evolução** — ver [mapeamento-produto-mvp.md](./mapeamento-produto-mvp.md).

---

## 1. Fluxo de caixa **realizado** (o que já aconteceu)

É o **registro fiel** do dinheiro que **entrou e saiu**: caixa e banco, por dia, semana ou mês.

**O que costuma incluir**

- Recebimentos de vendas e serviços  
- Pagamentos a fornecedores, salários, impostos e encargos  
- Transferências e tarifas  

**No Fluxo AI (hoje)**

- **Livro de caixa:** lançamentos de entrada/saída com categoria e resumo financeiro (`CashflowPanel` / API `cash_transactions`, `financial-summary`).  
- **Contas a receber e a pagar:** títulos com vencimento e vínculo opcional ao caixa ao liquidar (`ArApPanel`).  
- **Conciliação bancária (MVP):** importar extrato (CSV/OFX), sugerir correspondência com lançamentos do livro e registrar o vínculo — base para **automatizar** a checagem entre “banco” e “livro”.

**Papel da IA (visão de produto)**

- **Curto prazo:** apoio à **classificação e conciliação** (regras + similaridade de texto onde configurado), **menos retrabalho** manual.  
- **Médio prazo:** aprender **padrões por tenant** (ex.: fornecedores recorrentes, categorias) com supervisão humana.  
- **Importante:** decisões sensíveis (liquidar título, conciliar linha) devem permanecer **auditáveis** e, quando necessário, com **confirmação** do usuário.

---

## 2. Fluxo de caixa **projetado** (previsão)

É a **estimativa** de entradas e saídas **futuras**, para responder: *“Teremos caixa suficiente na data X?”*

**O que costuma incluir**

- Parcelas a receber e a pagar dentro de um horizonte  
- Custos fixos e variáveis recorrentes  
- Cenários (“e se atrasar 10 dias?” / “e se parcelar?”)

**No Fluxo AI (hoje)**

- **Visão de liquidez indicativa:** cruza **saldo histórico do caixa** com **AR/AP a vencer** no horizonte escolhido (`CashProjectionPanel` / `cash-projection`).  
- **Cenários persistidos:** salvar “fotos” de projeção para comparar situações (`cash_forecasts`), quando a infraestrutura estiver migrada.

**Papel da IA (visão de produto)**

- **Hoje:** o motor é **determinístico** sobre dados cadastrados (não é “bola de cristal” genérica).  
- **Evolução:** modelos podem incorporar **histórico** (sazonalidade, atraso médio de clientes, tendências) **por tenant**, sempre com **transparência** (“qual dado entrou no cálculo”).  
- **Exemplo de roadmap:** projetar recebimento com **atraso típico** por perfil de cliente; simular **“e se?”** (compra à vista vs parcelado) sobre o caixa projetado.

---

## 3. Comparativo: fluxo tradicional × fluxo inteligente

| Característica | Fluxo tradicional (manual / planilha) | Fluxo com apoio de dados e IA (direção Fluxo AI) |
|----------------|--------------------------------------|--------------------------------------------------|
| **Foco** | Registrar o passado | Passado **e** antecipar gargalos |
| **Atualização** | Manual ou importações esporádicas | Dados na API; integrações (ERP/banco) como **próximo passo** de integração |
| **Precisão** | Sujeita a erro de digitação e fórmula | **Regras + trilha de auditoria**; IA reduz trabalho repetitivo, não substitui governança |
| **Sazonalidade** | Estimada “no olho” | Pode ser **calculada** a partir de histórico quando houver volume suficiente **por empresa** |
| **Cenários** | Difícil simular rápido | **Snapshots** de projeção; no futuro, simulações parametrizadas (“e se…?”) |

---

## 4. Exemplos práticos (linguagem de negócio)

**Ex. 1 — Atraso típico de um cliente**  
O sistema identifica que certo perfil costuma pagar X dias após o vencimento; a **visão projetada** pode ajustar a data esperada da entrada (evolução; hoje use títulos com vencimento real + acompanhamento manual).

**Ex. 2 — “E se comprar à vista?”**  
Comparar dois **cenários salvos** de projeção (com e sem compra) — hoje via snapshots; no futuro, assistente sugere impacto no saldo mínimo do período.

**Ex. 3 — Categorização em massa**  
Conciliação e políticas por **descrição / fornecedor** reduzem classificar centenas de linhas iguais; IA pode **sugerir** categoria com confirmação.

**Ex. 4 — Sazonalidade (ex.: comissões de dezembro saindo em janeiro)**  
Com **histórico** e **títulos** bem lançados, relatórios e projeções mostram o **efeito mesa** no caixa; alertas automáticos são evolução natural.

---

## 5. Como começar na prática (Fluxo AI)

1. **Entrar e registrar a empresa** (tenant) na aplicação web.  
2. **Alimentar o realizado:** lançamentos de caixa e, quando possível, títulos a receber/pagar.  
3. **Conferir a visão projetada** no horizonte que importa para o negócio.  
4. **Usar conciliação** quando houver extrato digital (CSV/OFX).  
5. **Assistente:** buscar contexto em documentos e preparar tarefas para automação (integração técnica com agentes/Paperclip).  
6. **Histórico:** quanto mais meses de dados **consistentes** por tenant, melhor será, no futuro, qualidade de padrões e alertas.

---

## 6. Mensagem central

O objetivo é transformar o fluxo de caixa de **obrigação reativa** em **instrumento de decisão**: **ver o realizado com clareza**, **antecipar o projetado** e usar **IA e automação** onde reduzem risco e trabalho — **sempre com isolamento por empresa (tenant)** e rastreabilidade.

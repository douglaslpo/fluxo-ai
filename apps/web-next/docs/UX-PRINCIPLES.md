# Princípios de UX — Fluxo (usuário do negócio)

Objetivo: interface **simples para quem não é especialista em IA**, centrada no **fluxo de caixa**, e **compatível** com a evolução de **agentes** e com o **painel administrativo global** (operação da plataforma).

## 1. Linguagem

- Preferir **negócio**: caixa, a receber, a pagar, extrato, empresa — não “tenant”, “RAG”, “chunk”, “provider”.
- **Identificador da empresa (slug)** não é pedido ao cliente: é **gerado a partir do nome** e **mostrado só para conferência** (código interno).
- Termos técnicos só em **áreas avançadas** ou com explicação curta entre parênteses.
- **Assistente inteligente** = busca em documentos + preparação de tarefas; não exigir que o usuário entenda modelo ou API.

## 2. Hierarquia da home (`/`)

1. **Conta** (`/entrada`) — login + criar empresa se necessário; URL da API só em “Avançado”.
2. **Rotina financeira** — caixa → títulos → visão de dias (o núcleo do produto).
3. **Mensagens** — feedback claro do que aconteceu.
4. **Avançado** — conciliação com extrato **recolhida por padrão** (menos ruído para leigos).
5. **Assistente** — junto com “trechos encontrados” para **transparência** (decisão informada).

## 3. Administração global vs. app do cliente

- Esta app (**web-next**) = **uma empresa** e seu caixa + assistente.
- **Admin Global** = **toda a plataforma** (tickets, auditoria, custos de agentes, cadeias de LLM): público **técnico / operações**, não misturado na jornada do gestor leigo.

## 4. Evolução com agentes

- Novos agentes devem aparecer como **ações ou assistentes nomeados pelo benefício** (“Sugerir conciliação”, “Resumir títulos”), não pelo nome interno do agente.
- Manter **seção técnica** (integrações) separada da **leitura financeira** do dia a dia.

## 5. Acessibilidade e confiança

- Sempre que a IA atuar, mostrar **o que foi lido** (trechos) quando possível.
- Estados vazios com **próximo passo** explícito (“Faça X antes de Y”).

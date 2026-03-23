# Design system — Admin Global (`@fluxo/admin-web`)

Painel interno para operação da plataforma (tickets, auditoria, custos, Paperclip). Objetivos: **legibilidade**, **contraste acessível**, **hierarquia clara** e **componentes reutilizáveis**.

## Stack visual

- **Tailwind CSS** — utilitários e tokens estendidos em `tailwind.config.ts`.
- **Fonte** — `Plus Jakarta Sans` via `next/font` (`app/layout.tsx`), variável `--font-admin-sans`.
- **Cor de marca** — escala `brand` (esmeralda), uso principal em primários, foco e destaques.
- **Superfícies** — fundo `slate-50`, cartões brancos com borda `slate-200` e sombra `shadow-card`.

## Tokens CSS (`app/globals.css`)

| Variável            | Uso                          |
|---------------------|------------------------------|
| `--admin-radius`    | Raio base (alinha a `rounded-xl` nos cards) |
| `--admin-focus`     | Referência para foco custom (complementa ring Tailwind nos inputs) |
| `--admin-sidebar-w` | Reservado para futuro layout com sidebar |

## Componentes (`components/ui/`)

| Componente      | Função |
|-----------------|--------|
| `Button`        | `primary`, `secondary`, `outline`, `danger`, `ghost`; tamanhos `sm` / `md` / `lg`; `disabled` com opacidade explícita. |
| `Input` / `Textarea` | Borda, foco ring `brand`, estados `disabled`. |
| `Field`         | Label + hint opcional; agrupa controles de formulário. |
| `Card`          | Secção com título/descrição opcional; `id` para âncoras de navegação. |
| `Badge`         | Status compactos (`neutral`, `success`, `warning`, `danger`, `info`). |
| `EmptyState`    | Listas/tabelas vazias com mensagem orientando a próxima ação. |
| `StatusBanner`  | Feedback global (`neutral`, `success`, `error`, `warning`). |

## Layout (`components/layout/admin-shell.tsx`)

- Cabeçalho fixo com marca **Fluxo AI / Admin Global**, fundo com blur e **atalhos** para web-next e Paperclip (`admin-quick-links.tsx`; URLs via `NEXT_PUBLIC_FLUXO_WEB_URL` / `NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL`).
- **Navegação por âncoras** com scroll horizontal em ecrãs estreitos (`#inicio`, `#conexao`, `#tenant`, …) — requer `id` nos `Card`s / secções.
- **Secções** (`section-heading.tsx`): títulos “Plataforma”, “Operação e monitorização”, “Integração Paperclip ↔ Fluxo”, “Conhecimento e evolução”.
- **Persistência** (`lib/admin-persist.ts`): `sessionStorage` para URL da API e tenant (não guarda token).

## Padrões de UX

1. **Formulários** — sempre `Field` + `Input`; ações primárias à esquerda ou no topo do grupo; secundárias `outline` / `ghost`.
2. **Dados tabulares** — `overflow-x-auto` + `min-w-*` na tabela para mobile.
3. **Estados vazios** — nunca lista “em branco”; usar `EmptyState` com instrução (“Carregar painel”, “Informe tenant”, etc.).
4. **Feedback** — `StatusBanner` para mensagens de API; tom inferido em `page.tsx` via `inferStatusTone` (ajustar regex se novos textos forem adicionados).
5. **Segurança** — token admin como `type="password"`; hints lembrando que valores sensíveis não devem ser compartilhados.

## Evolução sugerida

- Tema escuro opcional (`class="dark"` + tokens).
- Sidebar colapsável usando `--admin-sidebar-w`.
- Toasts alinhados ao mesmo tom do `StatusBanner` (ex.: Sonner).

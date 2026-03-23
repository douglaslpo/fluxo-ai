# Design system — Fluxo AI (`@fluxo/web-next`)

App principal do MVP (localhost:3000): **auth**, **tenant**, **caixa**, **AR/AP**, **projeção**, **conciliação**, **RAG** e link para **/agentes** (Paperclip).

## Stack

- **Tailwind CSS** — `tailwind.config.ts` (pasta `features/` incluída no `content`).
- **Fonte:** Plus Jakarta Sans (`--font-fluxo-sans`) em `app/layout.tsx`.
- **Marca:** escala `brand` (esmeralda), alinhada ao admin (`@fluxo/admin-web`).

## Componentes (`components/ui/`)

| Componente | Uso |
|------------|-----|
| `Button` | variantes `primary`, `secondary`, `outline`, `danger`, `ghost`; `disabled` com opacidade. |
| `Input` | `forwardRef` (arquivos, formulários). |
| `Textarea` | Snippets e campos multi-linha. |
| `Field` | Label + hint; `className` opcional no wrapper. |
| `Card` | Agrupamento com título; `scroll-mt-40` para âncoras com header duplo. |
| `Badge` | Status em tabelas. |
| `EmptyState` | Listas vazias com próximo passo. |
| `StatusBanner` | Feedback global (tom inferido nas páginas). |
| `NativeSelect` | `<select>` estilizado. |

## Layout

- **Header global** (`app/layout.tsx`): logo + links Início / Agentes.
- **Home** (`FluxoHomeShell`): hero + **navegação** (`/entrada` como **Conta**, `#painel-liquidez`, `#caixa`, …); opcional `headerAside` (seletor de empresa / tenant).

## Padrões

1. Formulários em sub-cartões (`rounded-lg border bg-slate-50/50`).
2. Tabelas com `overflow-x-auto` + `min-w-*`.
3. Textos legais/técnicos em `text-sm text-slate-600` e `code` com `bg-slate-100`.

## Ver também

- `UX-PRINCIPLES.md` — linguagem, hierarquia e relação com o admin global.
- `apps/admin-web/docs/DESIGN-SYSTEM.md` — painel operacional.

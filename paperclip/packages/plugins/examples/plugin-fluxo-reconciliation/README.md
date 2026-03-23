# Fluxo AI — plugin Paperclip (conciliação)

Plugin de **agent tools** que chama a API Fluxo AI para o MVP de conciliação bancária.

## Tools (namespace `fluxoai-reconciliation:`)

| Nome local | Ação na API Fluxo |
|------------|-------------------|
| `list-pending-bank-lines` | `GET .../bank-reconciliation-lines?status_filter=pending` |
| `bank-combo-candidates` | `POST .../match-combo-candidates` |
| `bank-match-batch` | `POST .../match-batch` |

## Configuração da instância (JSON)

```json
{
  "fluxoApiBase": "http://127.0.0.1:8000",
  "bearerToken": "<JWT do POST /v1/auth/login na Fluxo>"
}
```

- **`tenantId`**: passe em **cada** tool (UUID do tenant). Quando o run vier do wakeup da Fluxo, use `payload.fluxoAi.tenantId` se disponível.
- **Segurança**: não versionar JWT; preferir token de curta duração ou fluxo OAuth futuro.

## Build

Na raiz do monorepo Paperclip:

```bash
pnpm --filter @paperclipai/plugin-fluxo-reconciliation build
```

## Instalação no Paperclip

Instalar a partir do caminho local do pacote (ajuste conforme a UI/API do Paperclip), habilitar o plugin e associar a um agente que precise conciliar extrato.

## Documentação Fluxo

- `docs/integrations/paperclip-conciliacao-tools.md`
- `docs/architecture/conciliacao-bancaria-mvp.md`
- `docs/architecture/modulos-fluxo-caixa-composicao.md`

## Ver também

- Callback de runs: `plugin-fluxo-ai-bridge` (`report-run-to-fluxo`)

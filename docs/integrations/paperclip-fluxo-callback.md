# Paperclip → Fluxo AI: callback de `agent_runs`

Objetivo: o Paperclip (plugin, rotina ou worker externo) notificar a API Fluxo quando uma execução terminar.

## Endpoint

`POST {FLUXO_API_BASE}/v1/agents/tasks/{task_id}/runs`

**Operação:** `GET {FLUXO_API_BASE}/health/db` — confirma PostgreSQL e se a tabela `agent_run_idempotency` existe (`agent_run_idempotency_table`), útil antes de usar o plugin com idempotência.

### Correlation id (dispatch → Paperclip → callback)

- No **`POST /v1/agents/tasks/{task_id}/dispatch`**: envie opcionalmente **`X-Fluxo-Correlation-Id`** (1–128 chars) ou `correlationId` no JSON do body. Se ambos faltarem, a API gera um UUID.
- O valor é incluído em **`payload.fluxoAi.correlationId`** no wakeup e reenviado como header **`X-Fluxo-Correlation-Id`** na chamada HTTP ao Paperclip.
- No **`POST .../runs`**: envie o **mesmo** header para aparecer em **`audit_logs.details.correlation_id`** (rastreio ponta a ponta).
- Resposta do dispatch inclui **`correlation_id`** espelhando o valor usado.

- `FLUXO_API_BASE`: por exemplo `http://127.0.0.1:8000` (uvicorn local) ou URL pública.
- Corpo JSON (mesmo contrato da API):

```json
{
  "agent_task_id": "<mesmo task_id da URL>",
  "status": "running|completed|failed",
  "output": {},
  "cost_usd": 0
}
```

## Autenticação (escolha uma)

### 1) API key (máquina-a-máquina)

Variável: `FLUXO_PAPERCLIP_CALLBACK_API_KEY`

Headers:

- `X-Fluxo-Callback-Key: <key>` **ou**
- `Authorization: Bearer <key>`

### 2) HMAC + corpo bruto (reforço opcional)

Variável: `FLUXO_PAPERCLIP_CALLBACK_HMAC_SECRET`

Quando o cliente envia **ambos** os headers abaixo, a API valida o HMAC sobre o **body exatamente como enviado** (mesmos bytes):

- `X-Fluxo-Timestamp`: epoch em segundos (inteiro, string)
- `X-Fluxo-Signature`: `HMAC-SHA256(secret, f"{timestamp}." + body)` em **hex minúsculo**

Janela de tempo: ±300 s em relação ao relógio do servidor.

Se `FLUXO_PAPERCLIP_CALLBACK_API_KEY` também estiver definida, com HMAC presente é **obrigatório** enviar também a API key (mesmo critério do item 1).

### Idempotência (recomendado em produção)

Header opcional: **`X-Fluxo-Idempotency-Key`** (1–200 caracteres, após `trim`).

- **Primeira** requisição com uma chave + corpo (bytes JSON): grava o run, associa chave → `SHA-256` do corpo e devolve o run criado.
- **Repetição** com a **mesma** chave na mesma task e o **mesmo** corpo: **não** cria outro run; responde com o run original e o header de resposta **`X-Fluxo-Idempotent-Replay: true`** (sem novo `agent_run` nem nova linha de auditoria de callback).
- Mesma chave e **corpo diferente**: **`409 Conflict`** (`Idempotency-Key ja usada com corpo diferente`).

O plugin `@paperclipai/plugin-fluxo-ai-bridge` envia por padrão `pc:{runId}:{taskId}:{status}`; é possível sobrescrever com o parâmetro opcional `idempotencyKey` na tool.

**Migração DB:** tabela `agent_run_idempotency` — em ambientes já existentes, aplicar `infra/docker/postgres/init/002_agent_run_idempotency.sql` ou rodar `infra/docker/postgres/apply-002-agent-run-idempotency.ps1` (`-UseDockerExec` ou `DATABASE_URL` + `psql`). Volumes novos do compose já executam `001` + `002` em ordem. Com header de idempotência e tabela ausente, a API responde **503** com instruções.

### 3) Token de usuário (testes / painel)

`Authorization: Bearer <token>` da sessão Fluxo (`POST /v1/auth/login`), com usuário que tenha `agents:manage` no tenant da task.

## Exemplo cURL (só API key)

```bash
curl -sS -X POST "http://127.0.0.1:8000/v1/agents/tasks/TASK_UUID/runs" \
  -H "Content-Type: application/json" \
  -H "X-Fluxo-Callback-Key: SUA_KEY" \
  -H "X-Fluxo-Correlation-Id: mesmo-do-dispatch" \
  -d '{"agent_task_id":"TASK_UUID","status":"completed","output":{},"cost_usd":0}'
```

## Exemplo Python (API key + HMAC)

```python
import hashlib, hmac, json, time, urllib.request

base = "http://127.0.0.1:8000"
task_id = "TASK_UUID"
api_key = "SUA_KEY"
hmac_secret = "SEU_SEGREDO_HMAC"

body = {
    "agent_task_id": task_id,
    "status": "completed",
    "output": {"ok": True},
    "cost_usd": 0,
}
raw = json.dumps(body, separators=(",", ":")).encode("utf-8")
ts = str(int(time.time()))
sig = hmac.new(hmac_secret.encode("utf-8"), f"{ts}.".encode("utf-8") + raw, hashlib.sha256).hexdigest()

req = urllib.request.Request(
    f"{base}/v1/agents/tasks/{task_id}/runs",
    data=raw,
    method="POST",
    headers={
        "Content-Type": "application/json",
        "X-Fluxo-Callback-Key": api_key,
        "X-Fluxo-Timestamp": ts,
        "X-Fluxo-Signature": sig,
    },
)
urllib.request.urlopen(req, timeout=30).read()
```

**Nota:** o JSON deve ser idêntico ao usado no cálculo do HMAC (idealmente `separators=(",", ":")` e sem espaços extras).

## Paperclip (plugin / automação)

1. Garanta que o processo do Paperclip alcance a API Fluxo (`127.0.0.1` vs `host.docker.internal` vs URL pública).
2. Use a capability de **HTTP outbound** do plugin (ex.: `ctx.http.fetch` no worker) com método `POST`, headers acima e body JSON.
3. Preencha `task_id` a partir de `payload.fluxoAi.taskId` enviado no wakeup (`dispatch` da API Fluxo).
4. **Evento `heartbeat.run.queued`:** o servidor Paperclip repassa um resumo em **`payload.fluxoAi`** (`taskId`, `correlationId`, `tenantId`, `agentKey`, `taskType`) para plugins e UIs — alinhe o callback com o mesmo `correlationId` quando aplicável.
5. **Plugin (opt-in):** na instância `@paperclipai/plugin-fluxo-ai-bridge`, `autoCallbackOnQueued: true` envia automaticamente `POST .../runs` com `status: running` ao enfileirar, com **`X-Fluxo-Idempotency-Key: pc-autoq:{heartbeatRunId}:{taskId}:running`** e `output.paperclipAutoQueued: true`. Requer migração `agent_run_idempotency` na API Fluxo e `callbackApiKey` no plugin.

### Plugin pronto no monorepo (`@paperclipai/plugin-fluxo-ai-bridge`)

Pacote: `paperclip/packages/plugins/examples/plugin-fluxo-ai-bridge`

- Build: na raiz do Paperclip, `pnpm --filter @paperclipai/plugin-fluxo-ai-bridge build`
- Instale o plugin na UI do Paperclip (caminho local da pasta do pacote).
- Configure na instância: `fluxoApiBase`, `callbackApiKey`, opcionalmente `hmacSecret`, `callbackMaxRetries`, `callbackRetryBaseMs`, **`autoCallbackOnQueued`** (ver README do pacote).
- Ferramenta do agente: **`report-run-to-fluxo`** (`taskId`, `status`, `costUsd`, `output`, opcional `idempotencyKey`; header `X-Fluxo-Idempotency-Key` automático).
- **JSON de exemplo:** painéis **web-next `/agentes`** ou **admin-web** (seção integração) → **“4) Gerar JSON…”** e **Copiar JSON** / **Copiar cURL** (`navigator.clipboard`). Smoke sem UI: `services/paperclip-integration/smoke-fluxo-api.ps1`.

Ver README do pacote para detalhes.

## Rede típica no Windows

- Paperclip em `http://127.0.0.1:3101`
- API Fluxo em `http://127.0.0.1:8000`

Se o caller estiver em outro host/container, ajuste a URL base e firewall.

## UI cliente (web-next)

Rota **`/agentes`**: login, escolha do tenant (`GET /v1/tenants/my`), criar task, dispatch Paperclip e gerar cURL de callback.  
A sessão (token, tenant, URL da API) é guardada em `sessionStorage` (`apps/web-next/lib/session.ts`) para alinhar com a página inicial.

A chave **`fluxoai_last_agent_task_id`** é compartilhada entre **web-next** e **admin-web** (mesmo browser): ao criar uma task na home (`/`) ou no admin, o `task_id` aparece pré-preenchido em `/agentes` ou na seção de integração do admin.

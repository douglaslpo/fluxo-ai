"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { CollapsibleSection } from "../../components/ui/collapsible-section";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { NativeSelect } from "../../components/ui/native-select";
import { StatusBanner } from "../../components/ui/status-banner";
import { Textarea } from "../../components/ui/textarea";
import {
  AGENT_INTEGRATION_PRESETS,
  createAgentTask,
  CUSTOM_PRESET_ID,
  dispatchAgentTask,
  findPreset,
} from "../../lib/domain/agents";
import { envDefaultPaperclipAgentId, loadFluxoSession, normalizeApiBase, saveFluxoSession } from "../../lib/session";

const API_DEFAULT = "http://localhost:8000";

function inferStatusTone(msg: string): "neutral" | "success" | "error" | "warning" {
  if (/Falha|falha|Erro|falhou|ausente/i.test(msg)) return "error";
  if (/OK|sucesso|criad|Copiado|Snippet|JSON|Task|Dispatch|restaurad|Empresas:|integração|pronto|gerad|acionad|Paperclip respondeu/i.test(msg))
    return "success";
  if (/antes|obrigat|primeiro|Gere|Faça login|expirad/i.test(msg)) return "warning";
  return "neutral";
}

type LoginResult = {
  access_token: string;
  user_id: string;
  expires_at: string;
};

type Tenant = {
  id: string;
  slug: string;
  name: string;
  created_at: string;
};

/** Três passos visíveis — o callback fica só em “Avançado”. */
const FLOW_STEPS = [
  { n: "1", label: "Sessão e empresa" },
  { n: "2", label: "Tipo de tarefa" },
  { n: "3", label: "Criar e Paperclip" },
] as const;

export default function AgentesPaperclipPage() {
  const [fluxoApiBase, setFluxoApiBase] = useState(API_DEFAULT);
  const [email, setEmail] = useState("admin@demo.com");
  const [password, setPassword] = useState("FluxoDemo!2025");
  const [token, setToken] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [myTenants, setMyTenants] = useState<Tenant[]>([]);
  const [tenantsLoaded, setTenantsLoaded] = useState(false);

  const [presetId, setPresetId] = useState("cashflow-realized-ai");
  const [agentKey, setAgentKey] = useState("treasury-ai-copilot");
  const [taskType, setTaskType] = useState("cashflow_realized_ai_review");

  const [paperclipApiBase, setPaperclipApiBase] = useState("http://127.0.0.1:3101/api");
  const [paperclipAgentId, setPaperclipAgentId] = useState("");
  const [integrationTaskId, setIntegrationTaskId] = useState("");
  const [lastCorrelationId, setLastCorrelationId] = useState("");

  const [callbackKeySnippet, setCallbackKeySnippet] = useState("");
  const [callbackSnippet, setCallbackSnippet] = useState("");
  const [pluginConfigSnippet, setPluginConfigSnippet] = useState("");

  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const api = () => normalizeApiBase(fluxoApiBase);

  const authHeader = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    }),
    [token],
  );

  /** Sessão / campo UI > NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID (dev). */
  const effectivePaperclipAgentId = useMemo(
    () => paperclipAgentId.trim() || envDefaultPaperclipAgentId(),
    [paperclipAgentId],
  );

  const applyPreset = useCallback((id: string) => {
    setPresetId(id);
    if (id === CUSTOM_PRESET_ID) return;
    const p = findPreset(id);
    if (p) {
      setAgentKey(p.agentKey);
      setTaskType(p.taskType);
    }
  }, []);

  const loadMyTenants = useCallback(async (): Promise<boolean> => {
    if (!token) return false;
    const res = await fetch(`${api()}/v1/tenants/my`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      setStatus("Não foi possível listar suas empresas — verifique o token ou a API.");
      setTenantsLoaded(true);
      return false;
    }
    const data: Tenant[] = await res.json();
    setMyTenants(data);
    setTenantsLoaded(true);
    if (data.length) {
      setTenantId((current) => {
        if (current && data.some((t) => t.id === current)) return current;
        const s = loadFluxoSession();
        const bySession = s.tenantId ? data.find((t) => t.id === s.tenantId) : undefined;
        const pick = bySession ?? data[0]!;
        saveFluxoSession({ tenantId: pick.id });
        return pick.id;
      });
    }
    return true;
  }, [token, fluxoApiBase]);

  useEffect(() => {
    const s = loadFluxoSession();
    setFluxoApiBase(s.apiBase || API_DEFAULT);
    setToken(s.token);
    setTenantId(s.tenantId);
    if (s.paperclipAgentId.trim()) {
      setPaperclipAgentId(s.paperclipAgentId.trim());
    }

    const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
    const taskFromUrl = params.get("task")?.trim() ?? "";
    const uuidOk = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskFromUrl);

    if (uuidOk) {
      setIntegrationTaskId(taskFromUrl);
      saveFluxoSession({ lastAgentTaskId: taskFromUrl });
      if (s.token) {
        setStatus(`Tarefa carregada pelo link (${taskFromUrl.slice(0, 8)}…). Confirme a empresa e envie ao Paperclip.`);
      } else {
        setStatus(`Tarefa guardada. Inicie sessão em Conta e empresa para continuar.`);
      }
    } else if (s.lastAgentTaskId) {
      setIntegrationTaskId(s.lastAgentTaskId);
      if (s.token) {
        setStatus(`Última tarefa na sessão: ${s.lastAgentTaskId.slice(0, 8)}…`);
      }
    } else if (s.token) {
      setStatus("Sessão ativa — empresas serão carregadas automaticamente.");
    } else {
      setStatus("Sem sessão — use Conta e empresa ou o bloco avançado abaixo.");
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadMyTenants();
  }, [token, loadMyTenants]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    const response = await fetch(`${api()}/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      setStatus("Não foi possível entrar. Confira e-mail, senha e se o servidor está no ar.");
      return;
    }
    const data: LoginResult = await response.json();
    setToken(data.access_token);
    saveFluxoSession({ token: data.access_token, apiBase: fluxoApiBase });
    setStatus("Login OK — a carregar empresas…");
  }

  function selectTenant(id: string) {
    setTenantId(id);
    saveFluxoSession({ tenantId: id });
    const t = myTenants.find((x) => x.id === id);
    setStatus(t ? `Empresa ativa: ${t.name}` : "Empresa selecionada.");
  }

  function buildCreatePayload() {
    const preset = presetId !== CUSTOM_PRESET_ID ? findPreset(presetId) : undefined;
    return {
      tenant_id: tenantId,
      agent_key: agentKey,
      task_type: taskType,
      micro_area: preset?.microArea ?? null,
      retrieval_query: preset?.retrievalQuery ?? "integracao paperclip fluxo ai",
      payload: {
        source: "web-next-agentes",
        presetKey: presetId,
        paperclip: {
          apiBase: paperclipApiBase,
          ...(effectivePaperclipAgentId ? { agent_id: effectivePaperclipAgentId } : {}),
        },
      },
    };
  }

  async function createTaskOnly() {
    if (!token || !tenantId) {
      setStatus("Confirme sessão e empresa antes de criar a tarefa.");
      return;
    }
    setBusy(true);
    try {
      const result = await createAgentTask(api(), token, buildCreatePayload());
      if (!result.ok) {
        setStatus(`Erro ao criar tarefa: ${result.message?.slice(0, 220) || result.status}`);
        return;
      }
      setIntegrationTaskId(result.data.id);
      saveFluxoSession({ lastAgentTaskId: result.data.id });
      setLastCorrelationId("");
      setStatus(`Tarefa criada (${result.data.id.slice(0, 8)}…). Pode enviar ao Paperclip.`);
    } finally {
      setBusy(false);
    }
  }

  async function dispatchOnly() {
    if (!token || !integrationTaskId.trim()) {
      setStatus("Informe ou crie o ID da tarefa antes de enviar ao Paperclip.");
      return;
    }
    setBusy(true);
    try {
      const result = await dispatchAgentTask(api(), token, integrationTaskId.trim(), {
        paperclipAgentId: effectivePaperclipAgentId || undefined,
      });
      if (!result.ok) {
        setLastCorrelationId("");
        const hint =
          /paperclip_agent_id ausente/i.test(result.message ?? "") || result.status === 400
            ? " Abra #referencia-paperclip, defina o UUID ou FLUXO_PAPERCLIP_AGENT_ID na API."
            : "";
        setStatus(`Envio ao Paperclip falhou: ${result.message?.slice(0, 240) || result.status}.${hint}`);
        return;
      }
      setLastCorrelationId(result.data.correlation_id);
      setStatus(
        `Paperclip respondeu HTTP ${result.data.paperclip_http_status}. Estado da tarefa: ${result.data.task_status}. Ref.: ${result.data.correlation_id.slice(0, 8)}…`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function createAndDispatch() {
    if (!token || !tenantId) {
      setStatus("Confirme sessão e empresa.");
      return;
    }
    setBusy(true);
    try {
      const created = await createAgentTask(api(), token, buildCreatePayload());
      if (!created.ok) {
        setStatus(`Erro ao criar tarefa: ${created.message?.slice(0, 220) || created.status}`);
        return;
      }
      const id = created.data.id;
      setIntegrationTaskId(id);
      saveFluxoSession({ lastAgentTaskId: id });

      const disp = await dispatchAgentTask(api(), token, id, {
        paperclipAgentId: effectivePaperclipAgentId || undefined,
      });
      if (!disp.ok) {
        setLastCorrelationId("");
        const hint =
          /paperclip_agent_id ausente/i.test(disp.message ?? "") || disp.status === 400
            ? " Abra «Referência Paperclip», cole o UUID do agente (UI Paperclip) ou defina FLUXO_PAPERCLIP_AGENT_ID em apps/api-python/.env."
            : " Confira FLUXO_PAPERCLIP_* na API.";
        setStatus(
          `Tarefa criada (${id.slice(0, 8)}…), mas o dispatch falhou: ${disp.message?.slice(0, 220) || disp.status}.${hint}`,
        );
        return;
      }
      setLastCorrelationId(disp.data.correlation_id);
      setStatus(
        `Tarefa criada e Paperclip acionado (HTTP ${disp.data.paperclip_http_status}). Ref.: ${disp.data.correlation_id.slice(0, 8)}…`,
      );
    } finally {
      setBusy(false);
    }
  }

  function clearLastTaskFromSession() {
    saveFluxoSession({ lastAgentTaskId: "" });
    setIntegrationTaskId("");
    setLastCorrelationId("");
    setStatus("ID da tarefa removido da sessão do navegador.");
  }

  function persistPaperclipAgent() {
    saveFluxoSession({ paperclipAgentId: paperclipAgentId.trim() });
    setStatus("ID do agente Paperclip guardado neste navegador (reutilizado no copiloto).");
  }

  function generateSnippet() {
    const base = api();
    const tid = integrationTaskId || "<TASK_UUID>";
    const key = callbackKeySnippet || "<FLUXO_PAPERCLIP_CALLBACK_API_KEY>";
    const compact = JSON.stringify({
      agent_task_id: tid,
      status: "completed",
      output: {},
      cost_usd: 0,
    });
    setCallbackSnippet(
      [
        `curl -sS -X POST "${base}/v1/agents/tasks/${tid}/runs" \\`,
        `  -H "Content-Type: application/json" \\`,
        `  -H "X-Fluxo-Callback-Key: ${key}" \\`,
        `  -H "X-Fluxo-Idempotency-Key: manual-${tid}-completed" \\`,
        `  -H "X-Fluxo-Correlation-Id: mesmo-valor-do-dispatch-ou-uuid" \\`,
        `  -d '${compact}'`,
        "",
        "# Correlation: payload.fluxoAi.correlationId no wakeup.",
        "# Plugin: @paperclipai/plugin-fluxo-ai-bridge → report-run-to-fluxo",
        "# Doc: docs/integrations/paperclip-fluxo-callback.md",
      ].join("\n"),
    );
    setStatus("cURL de callback gerado — copie para testes ou configure o plugin.");
  }

  function generatePluginInstanceJson() {
    const base = api();
    const key = callbackKeySnippet || "<FLUXO_PAPERCLIP_CALLBACK_API_KEY>";
    setPluginConfigSnippet(
      JSON.stringify(
        {
          fluxoApiBase: base,
          callbackApiKey: key,
          hmacSecret: "<opcional: FLUXO_PAPERCLIP_CALLBACK_HMAC_SECRET>",
          callbackMaxRetries: 3,
          callbackRetryBaseMs: 250,
          autoCallbackOnQueued: false,
        },
        null,
        2,
      ),
    );
    setStatus("JSON do plugin gerado.");
  }

  async function copySnippet(text: string, emptyHint: string, successLabel: string) {
    if (!text.trim()) {
      setStatus(emptyHint);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`Copiado: ${successLabel}`);
    } catch {
      setStatus(`Não foi possível copiar (${successLabel}).`);
    }
  }

  const activeTenant = myTenants.find((t) => t.id === tenantId);
  const preset = presetId !== CUSTOM_PRESET_ID ? findPreset(presetId) : undefined;

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50">
      <header className="border-b border-slate-200/90 bg-white/95 shadow-sm">
        <div className="mx-auto max-w-5xl space-y-4 px-4 py-5 lg:px-8">
          <div className="flex flex-wrap gap-3 text-sm font-semibold">
            <Link href="/" className="text-brand-700 underline-offset-2 hover:underline">
              ← Início
            </Link>
            <Link href="/fluxo-real-ia" className="text-slate-600 underline-offset-2 hover:text-brand-700 hover:underline">
              Caixa + IA
            </Link>
            <Link href="/fluxo-projetado-ia" className="text-slate-600 underline-offset-2 hover:text-brand-700 hover:underline">
              Projeção + IA
            </Link>
            <Link href="/entrada" className="text-slate-600 underline-offset-2 hover:text-brand-700 hover:underline">
              Conta e empresa
            </Link>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Assistente de integrações</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
              Paperclip e tarefas de agente
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
              Se já usa o app com login, a <strong className="text-slate-800">sessão é a mesma</strong> do restante do site.
              Aqui você escolhe o <strong className="text-slate-800">tipo de tarefa</strong>, cria o registo na API Fluxo e{" "}
              <strong className="text-slate-800">dispara o wakeup</strong> no Paperclip. Permissão na API:{" "}
              <code className="rounded bg-slate-100 px-1 font-mono text-xs">agents:manage</code>.
            </p>
          </div>
          <ol className="flex flex-wrap gap-2" aria-label="Etapas do fluxo">
            {FLOW_STEPS.map((s, i) => (
              <li key={s.n} className="flex items-center gap-2">
                {i > 0 ? <span className="text-slate-300" aria-hidden>→</span> : null}
                <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-100 text-[10px] text-brand-800">
                    {s.n}
                  </span>
                  {s.label}
                </span>
              </li>
            ))}
            <span className="text-xs text-slate-400">· Callback e cURL ficam em “Avançado”</span>
          </ol>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 lg:space-y-10 lg:px-8 lg:py-10">
        {status.trim() ? (
          <div id="status" className="scroll-mt-24">
            <StatusBanner message={status} tone={inferStatusTone(status)} />
          </div>
        ) : null}

        <Card
          id="passo-1"
          title="1 — Sessão e empresa"
          description="Quem já entrou no site traz o token automaticamente. A empresa ativa é a mesma do caixa e do copiloto."
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Estado da sessão</p>
                <p className="text-xs text-slate-600">
                  {token
                    ? "Autenticado — empresas carregadas automaticamente quando possível."
                    : "Sem token — use Conta e empresa ou o login no bloco avançado."}
                </p>
              </div>
              {token ? <Badge tone="success">Sessão ativa</Badge> : <Badge tone="warning">Sem sessão</Badge>}
            </div>

            {token && tenantsLoaded && myTenants.length > 0 ? (
              <Field label="Empresa para esta tarefa" htmlFor="tenant-sel" hint={activeTenant ? `Slug: ${activeTenant.slug}` : undefined}>
                <NativeSelect id="tenant-sel" value={tenantId} onChange={(e) => selectTenant(e.target.value)}>
                  {myTenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.slug})
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : null}

            {token && tenantsLoaded && myTenants.length === 0 ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
                Nenhuma empresa neste utilizador. Crie ou peça acesso em{" "}
                <Link href="/entrada" className="font-bold text-brand-800 underline-offset-2 hover:underline">
                  Conta e empresa
                </Link>
                .
              </p>
            ) : null}

            {!token ? (
              <p className="text-sm text-slate-600">
                O painel principal exige login. Abra{" "}
                <Link href="/entrada" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                  Conta e empresa
                </Link>{" "}
                ou use o formulário em “Avançado” se estiver a testar outra API.
              </p>
            ) : null}

            <Button type="button" variant="outline" size="sm" onClick={() => void loadMyTenants()} disabled={!token}>
              Recarregar lista de empresas
            </Button>

            <CollapsibleSection
              title="Avançado: URL da API e novo login"
              subtitle="Só necessário para mudar o servidor Fluxo, recuperar sessão expirada ou contas de teste."
              defaultOpen={false}
            >
              <Field
                label="URL da API Fluxo"
                htmlFor="api-base"
                hint="Atualiza a sessão do navegador (igual à página inicial)."
              >
                <Input
                  id="api-base"
                  value={fluxoApiBase}
                  onChange={(e) => {
                    setFluxoApiBase(e.target.value);
                    saveFluxoSession({ apiBase: e.target.value });
                  }}
                  autoComplete="url"
                />
              </Field>
              <form onSubmit={handleLogin} className="mt-4 space-y-4 rounded-xl border border-slate-100 bg-white p-4">
                <h3 className="text-sm font-bold text-slate-700">Login direto na API</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="E-mail" htmlFor="ag-email">
                    <Input id="ag-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                  </Field>
                  <Field label="Senha" htmlFor="ag-pw">
                    <Input
                      id="ag-pw"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                  </Field>
                </div>
                <Button type="submit">Entrar e atualizar sessão</Button>
              </form>
            </CollapsibleSection>
          </div>
        </Card>

        <Card
          id="passo-2-3"
          title="2 e 3 — Tarefa e envio ao Paperclip"
          description="Escolha um preset ou modo personalizado. O ID do agente pode vir do .env da API (FLUXO_PAPERCLIP_AGENT_ID), do campo abaixo, de NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID no Next, ou ficar guardado no payload da tarefa (paperclip.agent_id)."
        >
          <div className="space-y-5">
            <Field label="Preset de integração" htmlFor="preset-sel">
              <NativeSelect id="preset-sel" value={presetId} onChange={(e) => applyPreset(e.target.value)}>
                {AGENT_INTEGRATION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                <option value={CUSTOM_PRESET_ID}>Personalizado (editar códigos manualmente)</option>
              </NativeSelect>
            </Field>
            {preset ? <p className="text-sm text-slate-600">{preset.description}</p> : null}

            {presetId === CUSTOM_PRESET_ID ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Chave do agente" htmlFor="ag-key" hint="Código semântico na API">
                  <Input id="ag-key" value={agentKey} onChange={(e) => setAgentKey(e.target.value)} className="font-mono text-xs" />
                </Field>
                <Field label="Tipo de tarefa" htmlFor="ag-task">
                  <Input id="ag-task" value={taskType} onChange={(e) => setTaskType(e.target.value)} className="font-mono text-xs" />
                </Field>
              </div>
            ) : (
              <p className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs font-mono text-slate-700">
                agent_key={agentKey} · task_type={taskType}
              </p>
            )}

            {!effectivePaperclipAgentId ? (
              <p
                className="rounded-lg border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-950"
                role="status"
              >
                <strong className="font-semibold">Sem ID do agente para o dispatch.</strong> Defina{" "}
                <code className="rounded bg-white/80 px-1 font-mono text-xs">FLUXO_PAPERCLIP_AGENT_ID</code> em{" "}
                <code className="rounded bg-white/80 px-1 font-mono text-xs">apps/api-python/.env</code>, ou{" "}
                <code className="rounded bg-white/80 px-1 font-mono text-xs">NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID</code>{" "}
                no Next, ou abra <strong>Referência Paperclip</strong> e cole o UUID.
              </p>
            ) : envDefaultPaperclipAgentId() && !paperclipAgentId.trim() ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-2 text-xs text-emerald-950">
                A usar o ID definido em{" "}
                <code className="rounded bg-white/80 px-1 font-mono">NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID</code> até
                preencher o campo (opcional).
              </p>
            ) : null}

            <CollapsibleSection
              id="referencia-paperclip"
              title="Referência Paperclip (opcional)"
              subtitle="O UUID é enviado no dispatch e gravado em payload.paperclip.agent_id na criação da tarefa — assim «Só enviar» funciona mesmo sem reabrir o formulário."
              defaultOpen={!effectivePaperclipAgentId}
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <Field label="URL base API Paperclip (informativo)" htmlFor="pc-api">
                  <Input id="pc-api" value={paperclipApiBase} onChange={(e) => setPaperclipApiBase(e.target.value)} />
                </Field>
                <Field
                  label="ID do agente no Paperclip"
                  htmlFor="pc-agent"
                  hint="UUID na UI do Paperclip (agente). Guarda no navegador com o botão abaixo. Complementa FLUXO_PAPERCLIP_AGENT_ID."
                >
                  <Input
                    id="pc-agent"
                    value={paperclipAgentId}
                    onChange={(e) => setPaperclipAgentId(e.target.value)}
                    placeholder="UUID do agente"
                    className="font-mono text-xs"
                  />
                </Field>
              </div>
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={persistPaperclipAgent}>
                Guardar ID do agente no navegador
              </Button>
            </CollapsibleSection>

            <Field
              label="ID da tarefa na API Fluxo"
              htmlFor="task-id"
              hint="Preenchido ao criar, ou vindo do link ?task= / copiloto."
            >
              <Input
                id="task-id"
                value={integrationTaskId}
                onChange={(e) => setIntegrationTaskId(e.target.value)}
                placeholder="UUID da tarefa"
                className="font-mono text-xs"
              />
            </Field>
            <Button type="button" variant="ghost" size="sm" onClick={clearLastTaskFromSession}>
              Limpar ID guardado no navegador
            </Button>

            <div className="flex flex-col gap-3 rounded-xl border border-brand-100 bg-brand-50/40 p-4 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => void createAndDispatch()} disabled={!token || !tenantId || busy}>
                  {busy ? "A processar…" : "Criar tarefa e enviar ao Paperclip"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => void createTaskOnly()} disabled={!token || !tenantId || busy}>
                  Só criar tarefa
                </Button>
                <Button type="button" variant="outline" onClick={() => void dispatchOnly()} disabled={!token || !integrationTaskId.trim() || busy}>
                  Só enviar ao Paperclip
                </Button>
              </div>
            </div>
            {lastCorrelationId ? (
              <p className="text-xs text-slate-600">
                Última referência de correlação (auditoria):{" "}
                <code className="rounded bg-slate-100 px-1 font-mono">{lastCorrelationId}</code>
              </p>
            ) : null}
          </div>
        </Card>

        <CollapsibleSection
          id="passo-avancado-callback"
          title="Callback, plugin e cURL (avançado)"
          subtitle="Para quem configura o Paperclip manualmente ou testa POST /runs. Não é obrigatório para o fluxo feliz com plugin e variáveis FLUXO_PAPERCLIP_*."
          defaultOpen={false}
        >
          <div className="space-y-5">
            <p className="text-sm text-slate-600">
              Variáveis: <code className="rounded bg-slate-100 px-1 font-mono text-xs">FLUXO_PAPERCLIP_*</code> —{" "}
              <code className="rounded bg-slate-100 px-1 font-mono text-xs">services/paperclip-integration/README.md</code>
            </p>

            <Field
              label="Chave de callback (só para gerar texto)"
              htmlFor="cb-key"
              hint="Não é enviada ao servidor nesta página."
            >
              <Input
                id="cb-key"
                type="password"
                value={callbackKeySnippet}
                onChange={(e) => setCallbackKeySnippet(e.target.value)}
                autoComplete="off"
              />
            </Field>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-800">cURL de teste (callback)</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={generateSnippet}>
                  Gerar cURL
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => copySnippet(callbackSnippet, "Gere o cURL antes.", "cURL")}
                >
                  Copiar
                </Button>
              </div>
              <Textarea readOnly rows={10} value={callbackSnippet} placeholder="Clique em Gerar cURL…" className="mt-3 font-mono text-xs" />
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-800">JSON da instância do plugin</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={generatePluginInstanceJson}>
                  Gerar JSON
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => copySnippet(pluginConfigSnippet, "Gere o JSON antes.", "JSON")}
                >
                  Copiar
                </Button>
              </div>
              <Textarea readOnly rows={12} value={pluginConfigSnippet} placeholder="Clique em Gerar JSON…" className="mt-2 font-mono text-xs" />
            </div>
          </div>
        </CollapsibleSection>
      </div>
    </div>
  );
}

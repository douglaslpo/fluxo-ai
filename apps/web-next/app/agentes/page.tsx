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
  FLUXO_AGENT_CATALOG,
  postAgentRunWithUserToken,
} from "../../lib/domain/agents";
import { envDefaultPaperclipAgentId, loadFluxoSession, normalizeApiBase, saveFluxoSession } from "../../lib/session";
import { AgentReportViewer } from "../../features/integrations/AgentReportViewer";

const API_DEFAULT = "http://localhost:8000";

const REFINE_FOCUS_OPTIONS: { id: string; label: string }[] = [
  { id: "", label: "Sem preferência" },
  { id: "liquidez", label: "Liquidez e saldo disponível" },
  { id: "prazos", label: "Prazos e vencimentos" },
  { id: "cobranca", label: "Cobrança e recebíveis" },
  { id: "custos", label: "Custos e despesas" },
  { id: "projecao", label: "Projeção e cenários futuros" },
  { id: "conciliar", label: "Conciliação bancária" },
];

const REFINE_HORIZON_OPTIONS: { id: string; label: string }[] = [
  { id: "", label: "Sem preferência" },
  { id: "30", label: "Próximos 30 dias" },
  { id: "60", label: "Próximos 60 dias" },
  { id: "90", label: "Próximos 90 dias" },
  { id: "365", label: "Próximo ano (12 meses)" },
];

const REFINE_TOPIC_OPTIONS: { id: string; label: string }[] = [
  { id: "inadimplencia", label: "Inadimplência e atrasos" },
  { id: "caixa", label: "Movimentos de caixa" },
  { id: "projecao", label: "Projeção de caixa" },
  { id: "arap", label: "Contas a receber e a pagar" },
  { id: "documentos", label: "Documentos e notas fiscais" },
];

function composeRefinementNote(input: {
  focus: string;
  horizon: string;
  topics: string[];
  free: string;
}): string {
  const chunks: string[] = [];
  const focusText: Record<string, string> = {
    liquidez: "Priorizar liquidez e saldo disponível.",
    prazos: "Priorizar prazos e datas de vencimento.",
    cobranca: "Priorizar cobrança e recebíveis.",
    custos: "Priorizar custos e despesas.",
    projecao: "Priorizar projeção e cenários futuros.",
    conciliar: "Priorizar conciliação bancária.",
  };
  if (input.focus && focusText[input.focus]) chunks.push(focusText[input.focus]);

  if (input.horizon === "30") chunks.push("Considerar horizonte de cerca de 30 dias.");
  else if (input.horizon === "60") chunks.push("Considerar horizonte de cerca de 60 dias.");
  else if (input.horizon === "90") chunks.push("Considerar horizonte de cerca de 90 dias.");
  else if (input.horizon === "365") chunks.push("Considerar horizonte de cerca de 12 meses.");

  const topicText: Record<string, string> = {
    inadimplencia: "Aprofundar inadimplência e atrasos.",
    caixa: "Relacionar com movimentos de caixa.",
    projecao: "Cruzar com projeção de caixa.",
    arap: "Incluir contas a receber e a pagar.",
    documentos: "Referir documentos e notas fiscais quando relevante.",
  };
  for (const t of input.topics) {
    if (topicText[t]) chunks.push(topicText[t]);
  }
  if (input.free.trim()) chunks.push(input.free.trim());
  return chunks.join(" ");
}

function inferStatusTone(msg: string): "neutral" | "success" | "error" | "warning" {
  if (/Falha|falha|Erro|falhou|ausente/i.test(msg)) return "error";
  if (
    /OK|sucesso|criad|Copiado|Snippet|JSON|Task|Dispatch|restaurad|Empresas:|integração|pronto|gerad|acionad|respondeu HTTP|Executor|notificad/i.test(
      msg,
    )
  )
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

/** Passos em linguagem simples — detalhes técnicos ficam recolhidos. */
const FLOW_STEPS = [
  { n: "1", label: "Empresa" },
  { n: "2", label: "O que fazer" },
  { n: "3", label: "Enviar" },
] as const;

export default function AgentesIntegracaoPage() {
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
  /** Iteração passiva: relatório + lista (AgentReportViewer). */
  const [refreshTick, setRefreshTick] = useState(0);
  /** Refinar pedido: respostas guiadas → texto único (retrieval + payload). */
  const [refineFocus, setRefineFocus] = useState("");
  const [refineHorizon, setRefineHorizon] = useState("");
  const [refineTopics, setRefineTopics] = useState<string[]>([]);
  const [refineFreeText, setRefineFreeText] = useState("");

  const iterationNote = useMemo(
    () =>
      composeRefinementNote({
        focus: refineFocus,
        horizon: refineHorizon,
        topics: refineTopics,
        free: refineFreeText,
      }),
    [refineFocus, refineHorizon, refineTopics, refineFreeText],
  );

  function toggleRefineTopic(id: string) {
    setRefineTopics((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function clearRefinement() {
    setRefineFocus("");
    setRefineHorizon("");
    setRefineTopics([]);
    setRefineFreeText("");
  }
  const [testRunBusy, setTestRunBusy] = useState(false);
  const [testCurlSnippet, setTestCurlSnippet] = useState("");

  const api = () => normalizeApiBase(fluxoApiBase);

  /** Sessão / campo UI > NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID (dev). */
  const effectivePaperclipAgentId = paperclipAgentId.trim() || envDefaultPaperclipAgentId();

  const bumpActivity = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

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
    } else {
      setTenantId("");
      saveFluxoSession({ tenantId: "" });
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
        setStatus(`Pedido carregado pelo link (${taskFromUrl.slice(0, 8)}…). Confirme a empresa e envie ao assistente.`);
      } else {
        setStatus(`Pedido guardado. Inicie sessão em Conta e empresa para continuar.`);
      }
    } else if (s.lastAgentTaskId) {
      setIntegrationTaskId(s.lastAgentTaskId);
      if (s.token) {
        setStatus(`Último pedido na sessão: ${s.lastAgentTaskId.slice(0, 8)}…`);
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

  /** Atualização passiva periódica do histórico (tarefas/runs). */
  useEffect(() => {
    if (!token || !tenantId) return;
    const id = window.setInterval(() => setRefreshTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, [token, tenantId]);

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
    const baseQuery = preset?.retrievalQuery ?? "automacao fluxo ai tesouraria";
    const note = iterationNote.trim();
    const retrieval_query = note ? `${baseQuery} | ${note}` : baseQuery;
    return {
      tenant_id: tenantId,
      agent_key: agentKey,
      task_type: taskType,
      micro_area: preset?.microArea ?? null,
      retrieval_query,
      payload: {
        source: "web-next-agentes",
        presetKey: presetId,
        ...(note ? { user_iteration_notes: note } : {}),
        paperclip: {
          apiBase: paperclipApiBase,
          ...(effectivePaperclipAgentId ? { agent_id: effectivePaperclipAgentId } : {}),
        },
      },
    };
  }

  async function createTaskOnly() {
    if (!token || !tenantId) {
      setStatus("Confirme sessão e empresa antes de criar o pedido.");
      return;
    }
    setBusy(true);
    try {
      const result = await createAgentTask(api(), token, buildCreatePayload());
      if (!result.ok) {
        setStatus(`Erro ao criar pedido: ${result.message?.slice(0, 220) || result.status}`);
        return;
      }
      setIntegrationTaskId(result.data.id);
      saveFluxoSession({ lastAgentTaskId: result.data.id });
      setLastCorrelationId("");
      bumpActivity();
      setStatus(
        `Pedido criado (${result.data.id.slice(0, 8)}…). Pode notificar o assistente quando quiser — ou toque em «Carregar exemplo de resposta» no cartão verde acima para ver o relatório de imediato.`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatus(`Erro de rede ou resposta inválida ao criar pedido: ${msg.slice(0, 240)}`);
      console.error("[agentes] createTaskOnly", e);
      setTimeout(() => document.getElementById("status")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
    } finally {
      setBusy(false);
    }
  }

  async function dispatchOnly() {
    if (!token || !integrationTaskId.trim()) {
      setStatus("Informe ou crie o ID do pedido antes de notificar o assistente.");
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
            ? " Peça o código do executor à equipa ou abra «Detalhes opcionais» abaixo."
            : "";
        setStatus(`Notificação ao assistente falhou: ${result.message?.slice(0, 240) || result.status}.${hint}`);
        if (/paperclip_agent_id ausente/i.test(result.message ?? "")) {
          setTimeout(() => document.getElementById("executor-uuid")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
        }
        return;
      }
      setLastCorrelationId(result.data.correlation_id);
      bumpActivity();
      setStatus(
        `Executor respondeu HTTP ${result.data.paperclip_http_status}. Estado do pedido: ${result.data.task_status}. Ref.: ${result.data.correlation_id.slice(0, 8)}…`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatus(`Erro de rede ao notificar o assistente: ${msg.slice(0, 240)}`);
      console.error("[agentes] dispatchOnly", e);
      setTimeout(() => document.getElementById("status")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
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
        setStatus(`Erro ao criar pedido: ${created.message?.slice(0, 220) || created.status}`);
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
            ? " Abra «Detalhes opcionais» e cole o código do executor, ou peça à equipa para configurar o servidor."
            : " Confira a ligação com o serviço de automação.";
        setStatus(
          `Pedido criado (${id.slice(0, 8)}…), mas a notificação falhou: ${disp.message?.slice(0, 220) || disp.status}.${hint} Se faltar o UUID, preencha o campo «Código do executor» acima e use «Já tenho pedido — só notificar o assistente».`,
        );
        bumpActivity();
        if (/paperclip_agent_id ausente/i.test(disp.message ?? "")) {
          setTimeout(() => document.getElementById("executor-uuid")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
        }
        return;
      }
      setLastCorrelationId(disp.data.correlation_id);
      bumpActivity();
      setStatus(
        `Pedido criado e assistente notificado (ref. ${disp.data.correlation_id.slice(0, 8)}…). A resposta aparece no quadro em cima; pode também usar o cartão «Ver um exemplo de resposta» para ver o painel já preenchido.`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatus(`Erro de rede ou resposta inválida: ${msg.slice(0, 240)} Verifique o endereço da API em «Ajustes técnicos».`);
      console.error("[agentes] createAndDispatch", e);
      setTimeout(() => document.getElementById("status")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
    } finally {
      setBusy(false);
    }
  }

  function clearLastTaskFromSession() {
    saveFluxoSession({ lastAgentTaskId: "" });
    setIntegrationTaskId("");
    setLastCorrelationId("");
    setStatus("ID do pedido removido da sessão do navegador.");
  }

  function persistPaperclipAgent() {
    saveFluxoSession({ paperclipAgentId: paperclipAgentId.trim() });
    setStatus("Código do executor guardado neste navegador (reutilizado nos pedidos).");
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
        "# Plugin bridge Fluxo (repositório técnico) → report-run-to-fluxo",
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

  function effectiveTaskIdForTests(): string {
    return integrationTaskId.trim() || loadFluxoSession().lastAgentTaskId?.trim() || "";
  }

  async function sendTestAgentRun() {
    const tid = effectiveTaskIdForTests();
    if (!token || !tid) {
      setStatus(
        "Envie primeiro um pedido na secção de baixo, ou indique o número do pedido em «Detalhes opcionais».",
      );
      setTimeout(() => document.getElementById("fluxo-principal")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
      return;
    }
    setTestRunBusy(true);
    try {
      const result = await postAgentRunWithUserToken(api(), token, tid, {
        agent_task_id: tid,
        status: "completed",
        output: {
          summary: "Teste manual — painel /agentes.",
          markdown:
            "## Resposta de teste\n\nGravado com o **seu login** (sem executor). O bloco «Resultados dos pedidos» deve mostrar esta execução após atualizar.",
        },
        cost_usd: 0,
      });
      if (!result.ok) {
        setStatus(`Não foi possível carregar o exemplo: ${result.message?.slice(0, 220) || result.status}`);
        return;
      }
      bumpActivity();
      setStatus(
        `Pronto — exemplo carregado. O quadro «Resultados dos pedidos» em cima vai mostrar a análise em segundos (ou toque em «Atualizar»).`,
      );
      setTimeout(() => document.getElementById("relatorio-agentes")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatus(`Algo correu mal ao carregar o exemplo: ${msg.slice(0, 200)} Verifique se a API está ligada.`);
    } finally {
      setTestRunBusy(false);
    }
  }

  function generateTestCurlSnippet() {
    const tid = effectiveTaskIdForTests() || "<TASK_UUID>";
    const base = api();
    const payload = {
      agent_task_id: tid,
      status: "completed",
      output: {
        summary: "Teste via terminal",
        markdown: "## CLI\n\nResposta simulada.",
      },
      cost_usd: 0,
    };
    const compact = JSON.stringify(payload);
    setTestCurlSnippet(
      [
        `# Defina o token (login em /entrada ou resposta de POST /v1/auth/login):`,
        `export FLUXO_TOKEN="..."`,
        ``,
        `curl -sS -X POST "${base}/v1/agents/tasks/${tid}/runs" \\`,
        `  -H "Authorization: Bearer $FLUXO_TOKEN" \\`,
        `  -H "Content-Type: application/json" \\`,
        `  -H "X-Fluxo-Idempotency-Key: cli-test-$(date +%s)" \\`,
        `  -d '${compact.replace(/'/g, "'\\''")}'`,
      ].join("\n"),
    );
    setStatus("Texto para o terminal gerado — só se a sua equipa pedir (copie a partir do bloco «avançado»).");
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

  const preset = presetId !== CUSTOM_PRESET_ID ? findPreset(presetId) : undefined;

  const showActivityPanel = Boolean(token && tenantId && tenantsLoaded && myTenants.length > 0);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50">
      <header className="border-b border-slate-200/90 bg-white/95 shadow-sm">
        <div className="mx-auto max-w-2xl space-y-4 px-4 py-6 lg:max-w-5xl lg:px-8">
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
              Conta
            </Link>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Integrações</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
              Assistente e automações
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Escolha a <strong className="text-slate-800">empresa</strong> e o{" "}
              <strong className="text-slate-800">tipo de análise</strong>. O Fluxo regista o pedido e, quando a sua
              equipa tiver ligado o executor, o assistente processa-o em segundo plano.{" "}
              <span className="text-slate-500">É a mesma sessão do resto do produto — não precisa de voltar a entrar.</span>
            </p>
          </div>
          <ol className="flex flex-wrap items-center gap-2" aria-label="Passos">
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
          </ol>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 lg:max-w-5xl lg:space-y-8 lg:px-8 lg:py-10">
        {status.trim() ? (
          <div id="status" className="scroll-mt-24">
            <StatusBanner message={status} tone={inferStatusTone(status)} />
          </div>
        ) : null}

        {showActivityPanel ? (
          <>
            <AgentReportViewer
              apiBase={api()}
              tenantId={tenantId}
              token={token}
              refreshTick={refreshTick}
              sessionTaskId={integrationTaskId.trim() || undefined}
            />
            <Card
              id="demo-resposta-exemplo"
              title="Ver um exemplo de resposta"
              description="Quando a ligação automática ainda não estiver pronta, pode carregar aqui uma análise de exemplo — igual à que verá quando o assistente estiver a trabalhar por si. Um único passo, sem configurações."
            >
              <div className="space-y-5">
                {!effectiveTaskIdForTests() ? (
                  <div className="rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-4 text-sm text-slate-800">
                    <p className="font-medium text-slate-900">Primeiro envie um pedido</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      Use a secção <strong>«Enviar pedido»</strong> mais abaixo (ou o número do pedido em «Detalhes opcionais», se já tiver recebido por e-mail). Depois volte aqui e toque no botão verde.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => document.getElementById("fluxo-principal")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    >
                      Ir para enviar pedido
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm leading-relaxed text-slate-600">
                    Pedido em uso: <span className="font-mono text-xs text-slate-800">{effectiveTaskIdForTests().slice(0, 13)}…</span>{" "}
                    <span className="text-slate-400">(o último que criou ou colou na página)</span>
                  </p>
                )}

                <div className="rounded-2xl border-2 border-brand-200 bg-gradient-to-b from-white to-brand-50/40 p-4 sm:p-5">
                  <Button
                    type="button"
                    className="h-12 w-full text-base font-semibold shadow-md sm:h-11"
                    disabled={!token || !effectiveTaskIdForTests() || testRunBusy}
                    onClick={() => void sendTestAgentRun()}
                  >
                    {testRunBusy ? "A preparar o exemplo…" : "Carregar exemplo de resposta"}
                  </Button>
                  <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
                    O relatório em <strong className="text-slate-600">Resultados dos pedidos</strong> atualiza em poucos segundos. Se não vir logo, toque em «Atualizar» nesse quadro.
                  </p>
                </div>

                <CollapsibleSection
                  title="Terminal ou integração (opcional)"
                  subtitle="Só para quem prefere linha de comandos ou automatizar com a equipa técnica."
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={generateTestCurlSnippet}>
                        Gerar texto para o terminal
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => copySnippet(testCurlSnippet, "Gere o texto antes.", "comando")}
                      >
                        Copiar
                      </Button>
                    </div>
                    <Textarea
                      readOnly
                      rows={8}
                      value={testCurlSnippet}
                      placeholder="Abra esta secção e clique em «Gerar texto para o terminal»."
                      className="font-mono text-[11px]"
                    />
                  </div>
                </CollapsibleSection>
              </div>
            </Card>
          </>
        ) : null}

        <Card
          id="catalogo-agentes"
          title="Agentes do Fluxo"
          description="Toque num perfil para preparar o pedido em baixo. O quadro em cima mostra o resultado; pode ainda acrescentar notas para afinar a análise."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {FLUXO_AGENT_CATALOG.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  if (entry.defaultPresetId) {
                    applyPreset(entry.defaultPresetId);
                    setStatus(`Perfil «${entry.name}» — preset aplicado. Confirme a empresa e envie.`);
                  }
                  document.getElementById("fluxo-principal")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-brand-200 hover:shadow-md"
              >
                <p className="text-sm font-bold text-slate-900">{entry.name}</p>
                <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-700/90">
                  {entry.shortLabel}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{entry.focus}</p>
              </button>
            ))}
          </div>
        </Card>

        <Card
          id="fluxo-principal"
          title="Enviar pedido"
          description="Se já está com sessão iniciada noutra página, avança direto. Caso contrário, use Conta no menu."
        >
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <span className="font-medium">Sessão:</span>
              {token ? (
                <Badge tone="success">Iniciada</Badge>
              ) : (
                <>
                  <Badge tone="warning">Necessário entrar</Badge>
                  <Link href="/entrada" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                    Abrir Conta
                  </Link>
                </>
              )}
            </div>

            {token && tenantsLoaded && myTenants.length > 0 ? (
              <Field
                label="Empresa"
                htmlFor="tenant-sel"
                hint="A mesma que vê no início do Fluxo. Só aparecem empresas às quais tem acesso."
              >
                <NativeSelect id="tenant-sel" value={tenantId} onChange={(e) => selectTenant(e.target.value)}>
                  {myTenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : null}

            {token && tenantsLoaded && myTenants.length === 0 ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
                Ainda não tem empresa associada. Peça a um administrador ou use{" "}
                <Link href="/entrada" className="font-bold text-brand-800 underline-offset-2 hover:underline">
                  Conta
                </Link>
                .
              </p>
            ) : null}

            <div className="border-t border-slate-100 pt-6">
              <Field label="O que pretende fazer?" htmlFor="preset-sel">
                <NativeSelect id="preset-sel" value={presetId} onChange={(e) => applyPreset(e.target.value)}>
                  {AGENT_INTEGRATION_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                  <option value={CUSTOM_PRESET_ID}>Personalizado (equipa técnica)</option>
                </NativeSelect>
              </Field>
              {preset ? <p className="mt-2 text-sm leading-relaxed text-slate-600">{preset.description}</p> : null}

              {presetId === CUSTOM_PRESET_ID ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Identificador do assistente" htmlFor="ag-key" hint="Fornecido pela equipa técnica">
                    <Input id="ag-key" value={agentKey} onChange={(e) => setAgentKey(e.target.value)} className="font-mono text-xs" />
                  </Field>
                  <Field label="Tipo de pedido" htmlFor="ag-task" hint="Fornecido pela equipa técnica">
                    <Input id="ag-task" value={taskType} onChange={(e) => setTaskType(e.target.value)} className="font-mono text-xs" />
                  </Field>
                </div>
              ) : null}

              <div id="executor-uuid" className="scroll-mt-28 border-t border-slate-100 pt-6">
                <Field
                  label="Código do executor (UUID)"
                  htmlFor="executor-id-main"
                  hint="Necessário para «notificar o assistente». Igual a FLUXO_PAPERCLIP_AGENT_ID na API Python ou NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID no web (reinicie após mudar). Sem isto o pedido até cria, mas o envio falha."
                >
                  <Input
                    id="executor-id-main"
                    value={paperclipAgentId}
                    onChange={(e) => setPaperclipAgentId(e.target.value)}
                    onBlur={() => {
                      if (paperclipAgentId.trim()) saveFluxoSession({ paperclipAgentId: paperclipAgentId.trim() });
                    }}
                    placeholder="Cole o UUID do agente (painel Orquestração / equipa)"
                    className="font-mono text-xs"
                    autoComplete="off"
                  />
                </Field>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Button type="button" variant="outline" size="sm" onClick={persistPaperclipAgent}>
                    Guardar código neste navegador
                  </Button>
                  {envDefaultPaperclipAgentId() ? (
                    <span className="text-xs text-emerald-800">Também há valor em NEXT_PUBLIC (build).</span>
                  ) : null}
                </div>
              </div>

              <div id="pedido-refinar" className="scroll-mt-28 border-t border-slate-100 pt-6">
                <fieldset className="min-w-0 space-y-5 border-0 p-0">
                  <legend className="mb-1 text-base font-semibold text-slate-900">Refinar o pedido (opcional)</legend>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Responda às perguntas abaixo para orientar a próxima análise. As opções combinam-se num único pedido — pode usar depois de ler o relatório em cima.
                  </p>

                  <Field label="O que é mais importante nesta análise?" htmlFor="refine-focus">
                    <NativeSelect
                      id="refine-focus"
                      value={refineFocus}
                      onChange={(e) => setRefineFocus(e.target.value)}
                    >
                      {REFINE_FOCUS_OPTIONS.map((o) => (
                        <option key={o.id || "none"} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>

                  <Field label="Que horizonte de tempo quer considerar?" htmlFor="refine-horizon">
                    <NativeSelect
                      id="refine-horizon"
                      value={refineHorizon}
                      onChange={(e) => setRefineHorizon(e.target.value)}
                    >
                      {REFINE_HORIZON_OPTIONS.map((o) => (
                        <option key={o.id || "none-h"} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>

                  <div>
                    <p className="mb-2 text-sm font-medium text-slate-800" id="refine-topics-legend">
                      Quer que o assistente aprofunde em algum destes pontos?
                    </p>
                    <ul className="grid gap-2 sm:grid-cols-2" role="group" aria-labelledby="refine-topics-legend">
                      {REFINE_TOPIC_OPTIONS.map((o) => (
                        <li key={o.id}>
                          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 hover:border-brand-300">
                            <input
                              type="checkbox"
                              className="mt-0.5 size-4 shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                              checked={refineTopics.includes(o.id)}
                              onChange={() => toggleRefineTopic(o.id)}
                            />
                            <span>{o.label}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Field
                    label="Quer acrescentar algo em suas palavras?"
                    htmlFor="refine-free"
                    hint="Opcional — o que escrever aqui junta-se às opções acima."
                  >
                    <Textarea
                      id="refine-free"
                      rows={2}
                      value={refineFreeText}
                      onChange={(e) => setRefineFreeText(e.target.value)}
                      placeholder="Ex.: comparar com o trimestre anterior; focar num fornecedor específico…"
                      className="text-sm"
                    />
                  </Field>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/90 px-3 py-2">
                    <p className="text-xs text-slate-600">
                      {iterationNote.trim() ? (
                        <>
                          <span className="font-medium text-slate-700">Resumo do pedido refinado:</span>{" "}
                          <span className="text-slate-600">{iterationNote}</span>
                        </>
                      ) : (
                        <span className="text-slate-500">Nenhuma opção escolhida — o pedido segue só com o preset acima.</span>
                      )}
                    </p>
                    <Button type="button" variant="outline" size="sm" onClick={clearRefinement}>
                      Limpar respostas
                    </Button>
                  </div>
                </fieldset>
              </div>
            </div>

            {!effectivePaperclipAgentId ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-950" role="status">
                <strong className="font-semibold">Falta o UUID do executor</strong> — pode criar o pedido, mas a notificação só funciona depois de colar o código no campo acima (ou definir na API).{" "}
                <Link href="/fluxo-real-ia" className="font-semibold text-brand-800 underline-offset-2 hover:underline">
                  Caixa + IA
                </Link>{" "}
                funciona sem executor externo.
              </p>
            ) : (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-2 text-sm text-emerald-950">
                Executor identificado — pode notificar o assistente.
              </p>
            )}

            <div className="rounded-2xl border-2 border-brand-200 bg-gradient-to-b from-brand-50/80 to-white p-4 sm:p-5">
              <Button
                type="button"
                className="h-12 w-full text-base font-semibold shadow-md sm:h-11"
                onClick={() => void createAndDispatch()}
                disabled={!token || !tenantId || busy}
              >
                {busy ? "A enviar…" : "Criar pedido e notificar o assistente"}
              </Button>
              <p className="mt-2 text-center text-[11px] text-slate-500">
                Regista o pedido no Fluxo e pede ao serviço de automação para executar (quando estiver ligado).
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-brand-100/80 pt-4 text-sm">
                <button
                  type="button"
                  className="font-semibold text-brand-800 underline-offset-2 hover:underline disabled:opacity-40"
                  disabled={!token || !tenantId || busy}
                  onClick={() => void createTaskOnly()}
                >
                  Só guardar pedido (sem notificar agora)
                </button>
                <span className="hidden text-slate-300 sm:inline" aria-hidden>
                  ·
                </span>
                <button
                  type="button"
                  className="font-semibold text-slate-700 underline-offset-2 hover:underline disabled:opacity-40"
                  disabled={!token || !integrationTaskId.trim() || busy}
                  onClick={() => void dispatchOnly()}
                >
                  Já tenho pedido — só notificar o assistente
                </button>
              </div>
            </div>

            {lastCorrelationId ? (
              <p className="text-xs text-slate-500">
                Referência do envio (suporte):{" "}
                <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">{lastCorrelationId.slice(0, 12)}…</code>
              </p>
            ) : null}

            <CollapsibleSection
              title="Detalhes opcionais (número do pedido, URL técnica)"
              subtitle="O UUID do executor está no bloco principal «Código do executor»."
              defaultOpen={false}
            >
              <div className="space-y-4">
                <Field
                  label="Número do pedido no Fluxo"
                  htmlFor="task-id"
                  hint="Preenche sozinho quando cria aqui; pode colar se veio por e-mail ou link."
                >
                  <Input
                    id="task-id"
                    value={integrationTaskId}
                    onChange={(e) => setIntegrationTaskId(e.target.value)}
                    placeholder="Opcional"
                    className="font-mono text-xs"
                  />
                </Field>
                <Button type="button" variant="ghost" size="sm" onClick={clearLastTaskFromSession}>
                  Esquecer número guardado neste navegador
                </Button>

                <Field
                  label="Endereço do serviço de automação (informativo)"
                  htmlFor="pc-api"
                  hint="Gravado no pedido; só mexe se a equipa pedir."
                >
                  <Input id="pc-api" value={paperclipApiBase} onChange={(e) => setPaperclipApiBase(e.target.value)} className="font-mono text-xs" />
                </Field>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              title="Ajustes técnicos (servidor, outro login)"
              subtitle="Para mudar o endereço da API, testes ou sessão expirada."
              defaultOpen={false}
            >
              <div className="space-y-4">
                <Button type="button" variant="outline" size="sm" onClick={() => void loadMyTenants()} disabled={!token}>
                  Atualizar lista de empresas
                </Button>
                <Field label="Endereço da API Fluxo" htmlFor="api-base" hint="Normalmente não precisa alterar.">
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
                <form onSubmit={handleLogin} className="space-y-4 rounded-xl border border-slate-100 bg-white p-4">
                  <h3 className="text-sm font-bold text-slate-800">Entrar com outra conta (testes)</h3>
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
                  <Button type="submit">Entrar</Button>
                </form>
              </div>
            </CollapsibleSection>
          </div>
        </Card>

        <CollapsibleSection
          id="passo-avancado-callback"
          title="Para equipa técnica — callback, plugin e linha de comandos"
          subtitle="Não é necessário no dia a dia. Documentação para quem integra o runtime de agentes no servidor."
          defaultOpen={false}
        >
          <div className="space-y-5">
            <p className="text-sm text-slate-600">
              Variáveis de ambiente da API: prefixo <code className="rounded bg-slate-100 px-1 font-mono text-xs">FLUXO_PAPERCLIP_*</code> —{" "}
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

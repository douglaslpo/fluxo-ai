"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { AdminShell } from "../components/layout/admin-shell";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { EmptyState } from "../components/ui/empty-state";
import { Field } from "../components/ui/field";
import { Input } from "../components/ui/input";
import { StatusBanner } from "../components/ui/status-banner";
import { Textarea } from "../components/ui/textarea";
import { readApiErrorMessage } from "../lib/api-error";
import { loadAdminPersist, saveAdminApiBase, saveAdminTenantId } from "../lib/admin-persist";
import { envDefaultPaperclipAgentId } from "../lib/env-public";
import { loadLastAgentTaskId, saveFluxoSession } from "../lib/session";
import { SectionHeading } from "../components/ui/section-heading";

function inferStatusTone(msg: string): "neutral" | "success" | "error" | "warning" {
  if (/Falha|falha|negad|HTTP \d{3}/i.test(msg)) return "error";
  if (/sucesso|OK\b|carregad|Dispatch OK|Copiado|Task criada|Playbook|atualizado|Importado|gerado|Snippet|JSON/i.test(msg))
    return "success";
  if (/Informe|obrigat|Nenhuma|Gere o|antes|Clipboard/i.test(msg)) return "warning";
  return "neutral";
}

function ticketStatusTone(status: string): "neutral" | "success" | "warning" | "danger" | "info" {
  const s = status.toLowerCase();
  if (s === "closed" || s === "resolved") return "success";
  if (s === "in_progress") return "info";
  if (s === "open") return "neutral";
  return "warning";
}

function runStatusTone(status: string): "neutral" | "success" | "warning" | "danger" | "info" {
  if (status === "completed") return "success";
  if (status === "failed") return "danger";
  if (status === "running") return "info";
  return "neutral";
}

function normalizeApiBase(raw: string): string {
  return raw.trim().replace(/\/$/, "");
}

type Ticket = {
  id: string;
  tenant_id: string;
  title: string;
  status: string;
  priority: string;
  created_at: string;
};

type AuditLog = {
  id: string;
  tenant_id: string | null;
  action: string;
  resource_type: string;
  created_at: string;
};

type AgentRun = {
  id: string;
  tenant_id: string;
  agent_task_id: string;
  status: "running" | "completed" | "failed";
  cost_usd: string;
  cost_brl: string;
  currency: string;
  created_at: string;
};

type TenantOpsSummary = {
  tenant_id: string;
  open_tickets: number;
  in_progress_tickets: number;
  running_tasks: number;
  queued_tasks: number;
  active_playbooks: number;
  recent_runs_24h: number;
  recent_cost_24h_usd: string;
  recent_cost_24h_brl: string;
  currency: string;
};

type LlmProvider = {
  id: string;
  tenant_id: string;
  provider_key: string;
  model: string;
  priority: number;
  is_active: boolean;
};

type Playbook = {
  id: string;
  name: string;
  sector: string | null;
  market_segment: string | null;
  agent_key: string;
  task_type: string;
  is_active: boolean;
};

type PlaybookPreset = {
  key: string;
  name: string;
  description: string;
  default_agent_key: string;
  default_task_type: string;
};

type AgentTaskResponse = {
  id: string;
  tenant_id: string;
  agent_key: string;
  task_type: string;
  status: string;
  created_at: string;
};

type AgentDispatchResponse = {
  task_id: string;
  task_status: string;
  paperclip_http_status: number;
  paperclip_agent_id: string;
  correlation_id: string;
};

type PlatformTenant = {
  id: string;
  slug: string;
  name: string;
  created_at: string;
};

type PlatformMember = {
  tenant_id: string;
  user_id: string;
  role: string;
  email: string;
  full_name: string;
};

type RegistrationRequestItem = {
  id: string;
  email: string;
  full_name: string;
  status: string;
  created_at: string;
  rejection_reason: string | null;
};

export default function AdminHomePage() {
  const [fluxoApiBase, setFluxoApiBase] = useState("http://localhost:8000");
  const [paperclipApiBase, setPaperclipApiBase] = useState("http://127.0.0.1:3101/api");
  const [paperclipAgentId, setPaperclipAgentId] = useState("");
  const [agentKeyForTask, setAgentKeyForTask] = useState("cashflow-supervisor");
  const [taskTypeForTask, setTaskTypeForTask] = useState("cashflow_review");
  const [integrationTaskId, setIntegrationTaskId] = useState("");
  const [callbackKeyForSnippet, setCallbackKeyForSnippet] = useState("");
  const [callbackSnippet, setCallbackSnippet] = useState("");
  const [pluginConfigSnippet, setPluginConfigSnippet] = useState("");
  const [integrationStatus, setIntegrationStatus] = useState("");

  /** Campo manual ou NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID (build). */
  const effectivePaperclipAgentId = useMemo(
    () => paperclipAgentId.trim() || envDefaultPaperclipAgentId(),
    [paperclipAgentId],
  );

  const [platformTenants, setPlatformTenants] = useState<PlatformTenant[]>([]);
  const [platformMembers, setPlatformMembers] = useState<PlatformMember[]>([]);
  const [selectedPlatformTenantId, setSelectedPlatformTenantId] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("manager");
  const [ptSlug, setPtSlug] = useState("");
  const [ptName, setPtName] = useState("");
  const [ptOwnerEmail, setPtOwnerEmail] = useState("");
  const [ptOwnerName, setPtOwnerName] = useState("");

  const [registrationRequests, setRegistrationRequests] = useState<RegistrationRequestItem[]>([]);
  const [rejectDraft, setRejectDraft] = useState<{ id: string; reason: string } | null>(null);

  const [token, setToken] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [tenantIdForRuns, setTenantIdForRuns] = useState("");
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [opsSummary, setOpsSummary] = useState<TenantOpsSummary | null>(null);
  const [fallbackChain, setFallbackChain] = useState<LlmProvider[]>([]);
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [presets, setPresets] = useState<PlaybookPreset[]>([]);
  const [status, setStatus] = useState("Informe o token de admin.");
  const [panelLoadPending, setPanelLoadPending] = useState(false);
  const adminStatusRef = useRef<HTMLDivElement>(null);

  const api = () => normalizeApiBase(fluxoApiBase);

  useEffect(() => {
    const fromSession = loadLastAgentTaskId();
    if (fromSession) {
      setIntegrationTaskId((prev) => (prev.trim() ? prev : fromSession));
      setIntegrationStatus(`Task_id da sessão (ex.: web-next): ${fromSession}`);
    }
  }, []);

  useEffect(() => {
    const envId = envDefaultPaperclipAgentId();
    if (envId) {
      setPaperclipAgentId((prev) => (prev.trim() ? prev : envId));
    }
  }, []);

  useEffect(() => {
    const { apiBase, tenantId } = loadAdminPersist();
    if (apiBase) setFluxoApiBase(apiBase);
    if (tenantId) setTenantIdForRuns(tenantId);
  }, []);

  async function loadPlatformTenants() {
    const headers = { Authorization: `Bearer ${token}` };
    const r = await fetch(`${api()}/v1/platform/tenants`, { headers });
    if (!r.ok) {
      setStatus(`Falha ao listar empresas: ${await readApiErrorMessage(r, 260)}`);
      return;
    }
    const data: PlatformTenant[] = await r.json();
    setPlatformTenants(data);
    setStatus(`Empresas na plataforma: ${data.length}.`);
  }

  async function loadPlatformMembers(tenantId: string) {
    if (!tenantId) {
      setStatus("Escolha uma empresa.");
      return;
    }
    const r = await fetch(`${api()}/v1/platform/tenants/${tenantId}/memberships`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) {
      setStatus(`Falha ao listar membros: ${await readApiErrorMessage(r, 260)}`);
      return;
    }
    const data: PlatformMember[] = await r.json();
    setPlatformMembers(data);
    setStatus(`Membros carregados: ${data.length}.`);
  }

  async function upsertPlatformMember() {
    if (!selectedPlatformTenantId || !newMemberEmail.trim() || newMemberName.trim().length < 2) {
      setStatus("Tenant, e-mail e nome completo são obrigatórios.");
      return;
    }
    const r = await fetch(`${api()}/v1/platform/tenants/${selectedPlatformTenantId}/memberships`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user_email: newMemberEmail.trim(),
        full_name: newMemberName.trim(),
        role: newMemberRole,
      }),
    });
    if (!r.ok) {
      setStatus(`Falha ao gravar membro: ${await readApiErrorMessage(r, 260)}`);
      return;
    }
    setStatus("Utilizador associado à empresa (Fluxo). Mesmo e-mail entra em web-next /entrada.");
    await loadPlatformMembers(selectedPlatformTenantId);
  }

  async function createPlatformTenantWithOwner() {
    if (ptSlug.trim().length < 3 || ptName.trim().length < 2 || !ptOwnerEmail.trim() || ptOwnerName.trim().length < 2) {
      setStatus("Slug, nome da empresa, e-mail e nome do owner são obrigatórios.");
      return;
    }
    const r = await fetch(`${api()}/v1/platform/tenants`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        slug: ptSlug.trim(),
        name: ptName.trim(),
        owner_email: ptOwnerEmail.trim(),
        owner_full_name: ptOwnerName.trim(),
      }),
    });
    if (!r.ok) {
      setStatus(`Falha ao criar empresa: ${await readApiErrorMessage(r, 220)}`);
      return;
    }
    const created: PlatformTenant = await r.json();
    setStatus(
      `Empresa criada: ${created.name}. Owner entra em web-next /entrada com e-mail e senha (definida no pedido de cadastro ou pelo admin).`,
    );
    setSelectedPlatformTenantId(created.id);
    setTenantIdForRuns((prev) => (prev ? prev : created.id));
    await loadPlatformTenants();
    await loadPlatformMembers(created.id);
  }

  async function loadRegistrationRequests() {
    const r = await fetch(`${api()}/v1/platform/registration-requests`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) {
      setStatus(`Falha ao listar pedidos de cadastro: ${await readApiErrorMessage(r, 260)}`);
      return;
    }
    const data: RegistrationRequestItem[] = await r.json();
    setRegistrationRequests(data);
    setStatus(`Pedidos de cadastro pendentes: ${data.length}.`);
  }

  async function approveRegistrationRequest(requestId: string) {
    const r = await fetch(`${api()}/v1/platform/registration-requests/${requestId}/approve`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) {
      setStatus(`Aprovação falhou: ${await readApiErrorMessage(r, 260)}`);
      return;
    }
    setStatus("Pedido aprovado — utilizador pode entrar com o e-mail e a senha que definiu no registo.");
    setRejectDraft((d) => (d?.id === requestId ? null : d));
    await loadRegistrationRequests();
  }

  async function submitRegistrationReject() {
    if (!rejectDraft) return;
    const r = await fetch(`${api()}/v1/platform/registration-requests/${rejectDraft.id}/reject`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ reason: rejectDraft.reason.trim() || null }),
    });
    if (!r.ok) {
      setStatus(`Rejeição falhou: ${await readApiErrorMessage(r, 260)}`);
      return;
    }
    setStatus("Pedido rejeitado.");
    setRejectDraft(null);
    await loadRegistrationRequests();
  }

  async function loadAdminData() {
    const base = api();
    if (!base) {
      setStatus("URL da API em branco — defina a base (ex.: http://localhost:8000).");
      return;
    }

    setPanelLoadPending(true);
    setStatus("A carregar painel…");
    const headers = { Authorization: `Bearer ${token.trim()}` };
    try {
      const [ticketsRes, logsRes] = await Promise.all([
        fetch(`${base}/v1/admin/tickets`, { headers }),
        fetch(`${base}/v1/admin/audit-logs?limit=50`, { headers }),
      ]);

      if (!ticketsRes.ok || !logsRes.ok) {
        const bad = !ticketsRes.ok ? ticketsRes : logsRes;
        setStatus(`Falha ao carregar painel admin: ${await readApiErrorMessage(bad, 280)}`);
        return;
      }

      const [ticketsData, logsData] = await Promise.all([ticketsRes.json(), logsRes.json()]);
      setTickets(ticketsData);
      setLogs(logsData);
      setStatus("Painel carregado com sucesso.");
    } catch (e) {
      setStatus(
        `Falha de rede ao carregar painel: ${e instanceof Error ? e.message : String(e)} — confirme que a API está a correr em ${base}.`,
      );
    } finally {
      setPanelLoadPending(false);
      requestAnimationFrame(() => {
        adminStatusRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
  }

  async function loadTenantRuns() {
    if (!tenantIdForRuns) {
      setStatus("Informe um tenant_id para carregar runs.");
      return;
    }
    const response = await fetch(`${api()}/v1/tenants/${tenantIdForRuns}/agents/runs?limit=100`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) {
      setStatus(`Falha ao carregar runs: ${await readApiErrorMessage(response, 260)}`);
      return;
    }
    const data: AgentRun[] = await response.json();
    setRuns(data);
    setStatus(`Runs carregados: ${data.length}`);
  }

  async function loadOpsAndFallback() {
    if (!tenantIdForRuns) {
      setStatus("Informe um tenant_id para carregar KPIs.");
      return;
    }
    const headers = { Authorization: `Bearer ${token}` };
    const [opsRes, chainRes, playbooksRes, presetsRes] = await Promise.all([
      fetch(`${api()}/v1/tenants/${tenantIdForRuns}/ops-summary`, { headers }),
      fetch(`${api()}/v1/tenants/${tenantIdForRuns}/llm-providers/fallback-chain`, { headers }),
      fetch(`${api()}/v1/tenants/${tenantIdForRuns}/playbooks`, { headers }),
      fetch(`${api()}/v1/playbook-presets`, { headers })
    ]);
    if (!opsRes.ok || !chainRes.ok || !playbooksRes.ok || !presetsRes.ok) {
      const bad = !opsRes.ok ? opsRes : !chainRes.ok ? chainRes : !playbooksRes.ok ? playbooksRes : presetsRes;
      setStatus(`Falha ao carregar KPIs/playbooks: ${await readApiErrorMessage(bad, 280)}`);
      return;
    }
    const [opsData, chainData, playbooksData, presetsData] = await Promise.all([
      opsRes.json(),
      chainRes.json(),
      playbooksRes.json(),
      presetsRes.json()
    ]);
    setOpsSummary(opsData);
    setFallbackChain(chainData);
    setPlaybooks(playbooksData);
    setPresets(presetsData);
    setStatus("KPIs, fallback chain, playbooks e presets carregados.");
  }

  async function runPlaybook(playbookId: string) {
    if (!tenantIdForRuns) {
      setStatus("Informe tenant_id para executar playbook.");
      return;
    }
    const response = await fetch(`${api()}/v1/tenants/${tenantIdForRuns}/playbooks/${playbookId}/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) {
      setStatus(`Falha ao executar playbook: ${await readApiErrorMessage(response, 260)}`);
      return;
    }
    setStatus("Playbook executado: task criada com sucesso.");
    await loadTenantRuns();
  }

  async function createPlaybookFromPreset(presetKey: string) {
    if (!tenantIdForRuns) {
      setStatus("Informe tenant_id para criar playbook de preset.");
      return;
    }
    const response = await fetch(`${api()}/v1/tenants/${tenantIdForRuns}/playbooks/from-preset/${presetKey}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) {
      setStatus(`Falha ao criar playbook: ${await readApiErrorMessage(response, 260)}`);
      return;
    }
    setStatus("Playbook criado a partir do preset.");
    await loadOpsAndFallback();
  }

  async function disablePlaybook(playbook: Playbook) {
    const response = await fetch(`${api()}/v1/tenants/${tenantIdForRuns}/playbooks/${playbook.id}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name: playbook.name,
        sector: playbook.sector,
        market_segment: playbook.market_segment,
        agent_key: playbook.agent_key,
        task_type: playbook.task_type,
        micro_area: null,
        retrieval_query: null,
        provider_key: null,
        model: null,
        payload_template: {},
        is_active: false
      })
    });
    if (!response.ok) {
      setStatus(`Falha ao desativar playbook: ${await readApiErrorMessage(response, 260)}`);
      return;
    }
    setStatus("Playbook desativado.");
    await loadOpsAndFallback();
  }

  async function createFluxoAgentTask() {
    if (!token || !tenantIdForRuns) {
      setIntegrationStatus("Token e tenant_id são obrigatórios.");
      return;
    }
    const res = await fetch(`${api()}/v1/agents/tasks`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        tenant_id: tenantIdForRuns,
        agent_key: agentKeyForTask,
        task_type: taskTypeForTask,
        payload: {
          source: "admin-web",
          paperclip: {
            apiBase: paperclipApiBase,
            ...(effectivePaperclipAgentId ? { agent_id: effectivePaperclipAgentId } : {}),
          },
        },
      })
    });
    if (!res.ok) {
      setIntegrationStatus(`Falha ao criar task: ${await readApiErrorMessage(res, 280)}`);
      return;
    }
    const data: AgentTaskResponse = await res.json();
    setIntegrationTaskId(data.id);
    saveFluxoSession({ lastAgentTaskId: data.id });
    setIntegrationStatus(`Task criada: ${data.id}`);
    await loadTenantRuns();
  }

  function importTaskIdFromSharedSession() {
    const id = loadLastAgentTaskId();
    if (!id) {
      setIntegrationStatus("Nenhuma última task em sessionStorage (chave compartilhada com web-next).");
      return;
    }
    setIntegrationTaskId(id);
    setIntegrationStatus(`Importado da sessão: ${id}`);
  }

  async function dispatchTaskToPaperclip() {
    if (!token || !integrationTaskId) {
      setIntegrationStatus("Token e task_id (crie a task antes) são obrigatórios.");
      return;
    }
    const body: Record<string, string> = {};
    if (effectivePaperclipAgentId) {
      body.paperclip_agent_id = effectivePaperclipAgentId;
    }
    const correlationId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `corr-${Date.now()}`;
    const res = await fetch(`${api()}/v1/agents/tasks/${integrationTaskId}/dispatch`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Fluxo-Correlation-Id": correlationId
      },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const msg = await readApiErrorMessage(res, 320);
      setIntegrationStatus(
        `Falha no dispatch: ${msg}${/paperclip_agent_id ausente/i.test(msg) ? " — defina FLUXO_PAPERCLIP_AGENT_ID na API, preencha o UUID abaixo ou NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID no .env.local." : ""}`,
      );
      return;
    }
    const data: AgentDispatchResponse = await res.json();
    setIntegrationStatus(
      `Dispatch OK — Paperclip HTTP ${data.paperclip_http_status}, task_status=${data.task_status}, agent=${data.paperclip_agent_id}, correlation=${data.correlation_id}`
    );
  }

  function generateCallbackSnippet() {
    const base = api();
    const taskId = integrationTaskId || "<TASK_UUID>";
    const key = callbackKeyForSnippet || "<FLUXO_PAPERCLIP_CALLBACK_API_KEY>";
    const compact = JSON.stringify({
      agent_task_id: taskId,
      status: "completed",
      output: {},
      cost_usd: 0
    });
    const curl = [
      `# Callback (Bash) — mesmos bytes do body importam se usar HMAC`,
      `curl -sS -X POST "${base}/v1/agents/tasks/${taskId}/runs" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -H "X-Fluxo-Callback-Key: ${key}" \\`,
      `  -H "X-Fluxo-Idempotency-Key: manual-${taskId}-completed" \\`,
      `  -H "X-Fluxo-Correlation-Id: mesmo-valor-do-dispatch" \\`,
      `  -d '${compact}'`,
      "",
      "# Correlation: alinhe com payload.fluxoAi.correlationId do wakeup / header do dispatch.",
      "# Idempotencia: mesma chave + mesmo JSON → replay (header X-Fluxo-Idempotent-Replay). Migração: infra/docker/postgres/init/002_*.sql ou apply-002-agent-run-idempotency.ps1",
      "# Paperclip: plugin @paperclipai/plugin-fluxo-ai-bridge — tool report-run-to-fluxo",
      "# Docs: docs/integrations/paperclip-fluxo-callback.md",
      ""
    ];
    if (callbackKeyForSnippet) {
      curl.push(
        "# HMAC opcional: defina FLUXO_PAPERCLIP_CALLBACK_HMAC_SECRET na API e use o exemplo Python no doc acima."
      );
    }
    setCallbackSnippet(curl.join("\n"));
    setIntegrationStatus("Snippet gerado — copie do campo abaixo.");
  }

  function generatePluginInstanceJson() {
    const base = api();
    const key = callbackKeyForSnippet || "<FLUXO_PAPERCLIP_CALLBACK_API_KEY>";
    const obj = {
      fluxoApiBase: base,
      callbackApiKey: key,
      hmacSecret: "<opcional: mesmo FLUXO_PAPERCLIP_CALLBACK_HMAC_SECRET na API>",
      callbackMaxRetries: 3,
      callbackRetryBaseMs: 250,
      autoCallbackOnQueued: false,
    };
    setPluginConfigSnippet(JSON.stringify(obj, null, 2));
    setIntegrationStatus(
      "JSON da instância do plugin gerado — Paperclip → Plugins → @paperclipai/plugin-fluxo-ai-bridge → config."
    );
  }

  async function copyIntegrationText(text: string, emptyMsg: string, okMsg: string) {
    if (!text.trim()) {
      setIntegrationStatus(emptyMsg);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setIntegrationStatus(okMsg);
    } catch {
      setIntegrationStatus(`Clipboard indisponível — selecione o texto manualmente. (${okMsg})`);
    }
  }

  const totalCostBrl = runs.reduce((acc, run) => acc + Number(run.cost_brl), 0);

  async function updateTicketStatus(ticketId: string, nextStatus: "open" | "in_progress" | "closed") {
    const response = await fetch(`${api()}/v1/admin/tickets/${ticketId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ status: nextStatus })
    });
    if (!response.ok) {
      setStatus(`Falha ao atualizar ticket: ${await readApiErrorMessage(response, 260)}`);
      return;
    }
    setStatus(`Ticket atualizado para ${nextStatus}.`);
    await loadAdminData();
  }

  return (
    <AdminShell>
      <Card
        id="inicio"
        className="border-brand-200/70 bg-gradient-to-br from-brand-50/90 via-white to-white shadow-card-md"
        title="Começar em 3 passos"
        description="Fluxo típico para operar o painel em desenvolvimento local."
      >
        <ol className="list-inside list-decimal space-y-2.5 text-sm leading-relaxed text-slate-700 marker:font-semibold marker:text-brand-700">
          <li>
            Defina a <strong className="text-slate-900">URL da API</strong> e cole o <strong className="text-slate-900">token Bearer</strong> de
            admin — depois <em>Carregar painel</em>.
          </li>
          <li>
            Informe o <strong className="text-slate-900">Tenant ID</strong> (UUID) e use <em>KPIs + fallback chain</em> ou{" "}
            <em>Carregar runs</em>.
          </li>
          <li>
            Em{" "}
            <a href="#paperclip" className="font-semibold text-brand-800 underline-offset-2 hover:underline">
              Paperclip
            </a>
            , crie a task e faça dispatch; o UUID do agente pode vir de{" "}
            <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID</code> no{" "}
            <code className="font-mono text-[11px]">.env.local</code> do admin.
          </li>
        </ol>
        <p className="mt-4 rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs text-slate-600">
          A URL da API e o tenant são <strong className="text-slate-800">guardados nesta sessão</strong> do navegador. O token{" "}
          <strong className="text-slate-800">não</strong> é persistido. O Paperclip corre noutra origem (porta) —{" "}
          <strong className="text-slate-800">tem de colar aqui</strong> o Bearer; não sincroniza automaticamente com as definições do
          Paperclip. No <strong className="text-slate-800">cabeçalho</strong> há atalhos para Web cliente, Paperclip e API (health/docs)
          — alinhe portas com{" "}
          <code className="rounded bg-white px-1 font-mono text-[11px]">NEXT_PUBLIC_FLUXO_*</code> no{" "}
          <code className="font-mono text-[11px]">.env.local</code>, como no web-next.
        </p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          id="conexao"
          title="Conexão com a API"
          description="URL do backend Fluxo e token Bearer de administrador da plataforma."
        >
          <div className="space-y-4">
            <Field label="URL base da API Fluxo" htmlFor="fluxoApi">
              <Input
                id="fluxoApi"
                value={fluxoApiBase}
                onChange={(e) => {
                  setFluxoApiBase(e.target.value);
                  saveAdminApiBase(e.target.value);
                }}
                placeholder="http://localhost:8000"
                autoComplete="url"
              />
            </Field>
            <Field
              label="Token Bearer do admin"
              htmlFor="token"
              hint="Não partilhe. Use o JWT de administrador da plataforma Fluxo (quem chama /v1/admin/*). Pode ser o mesmo texto que guardou no Paperclip (Definições → Fluxo), mas o Admin Global não lê o armazenamento do Paperclip — tem de colar aqui. Não use o token de sessão do próprio Paperclip."
            >
              <Input
                id="token"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="cole o access_token aqui"
                autoComplete="off"
              />
            </Field>
            <Button
              type="button"
              onClick={loadAdminData}
              disabled={!token.trim() || panelLoadPending}
            >
              {panelLoadPending ? "A carregar…" : "Carregar painel"}
            </Button>
          </div>
        </Card>

        <Card
          id="tenant"
          title="Tenant e dados operacionais"
          description="Runs, KPIs, cadeia LLM e playbooks usam o UUID do tenant abaixo."
        >
          <div className="space-y-4">
            <Field label="Tenant ID (UUID)" htmlFor="tenantRuns">
              <Input
                id="tenantRuns"
                value={tenantIdForRuns}
                onChange={(e) => {
                  setTenantIdForRuns(e.target.value);
                  saveAdminTenantId(e.target.value);
                }}
                placeholder="uuid do tenant"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={loadTenantRuns}
                disabled={!token || !tenantIdForRuns}
              >
                Carregar runs do tenant
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={loadOpsAndFallback}
                disabled={!token || !tenantIdForRuns}
              >
                KPIs + fallback chain
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <div ref={adminStatusRef} className="scroll-mt-4">
        <StatusBanner message={status} tone={inferStatusTone(status)} />
      </div>

      <SectionHeading
        title="Plataforma"
        subtitle="Pedidos de registo em /entrada e gestão de empresas e membros (sem ser membro do tenant)."
      />

      <Card
        id="pedidos-cadastro"
        title="Pedidos de cadastro (admin global)"
        description="Utilizadores que se registaram em web-next /entrada (Criar conta). Aprovar cria a conta com a senha que eles enviaram; rejeitar mantém o registo recusado."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={loadRegistrationRequests} disabled={!token}>
              Carregar pedidos pendentes
            </Button>
          </div>
          {registrationRequests.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Pedido</th>
                    <th className="px-3 py-2">E-mail</th>
                    <th className="px-3 py-2">Nome</th>
                    <th className="px-3 py-2">Data</th>
                    <th className="px-3 py-2">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registrationRequests.map((req) => (
                    <tr key={req.id} className="bg-white">
                      <td className="px-3 py-2 font-mono text-xs text-slate-500">{req.id.slice(0, 8)}…</td>
                      <td className="px-3 py-2">{req.email}</td>
                      <td className="px-3 py-2">{req.full_name}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">
                        {new Date(req.created_at).toLocaleString("pt-BR")}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="secondary" onClick={() => approveRegistrationRequest(req.id)}>
                            Aprovar
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setRejectDraft({ id: req.id, reason: "" })}
                          >
                            Rejeitar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              Nenhum pedido carregado. Use o botão acima (requer token de administrador da plataforma).
            </p>
          )}

          {rejectDraft ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-4">
              <p className="text-sm font-semibold text-amber-950">Rejeitar pedido {rejectDraft.id.slice(0, 8)}…</p>
              <div className="mt-3">
                <Field label="Motivo (opcional)" htmlFor="reg-reject-reason">
                <Textarea
                  id="reg-reject-reason"
                  value={rejectDraft.reason}
                  onChange={(e) => setRejectDraft({ ...rejectDraft, reason: e.target.value })}
                  rows={3}
                  placeholder="Ex.: e-mail institucional obrigatório"
                />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" onClick={submitRegistrationReject}>
                  Confirmar rejeição
                </Button>
                <Button type="button" variant="outline" onClick={() => setRejectDraft(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      <Card
        id="organismo"
        title="Organismo: empresas e utilizadores (Fluxo)"
        description="CRUD em nível de plataforma — não exige que o admin seja membro do tenant. O mesmo utilizador criado aqui entra em web-next /entrada; Paperclip usa tenant_id nas integrações, sem segundo cadastro de pessoa."
      >
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={loadPlatformTenants} disabled={!token}>
              Carregar todas as empresas
            </Button>
          </div>
          {platformTenants.length > 0 ? (
            <Field label="Empresa (tenant)" htmlFor="platform-tenant-pick">
              <select
                id="platform-tenant-pick"
                className="w-full max-w-xl rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                value={selectedPlatformTenantId}
                onChange={(e) => setSelectedPlatformTenantId(e.target.value)}
              >
                <option value="">Selecione…</option>
                {platformTenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.slug})
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => loadPlatformMembers(selectedPlatformTenantId)}
              disabled={!token || !selectedPlatformTenantId}
            >
              Carregar membros
            </Button>
          </div>
          {platformMembers.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">E-mail</th>
                    <th className="px-3 py-2">Nome</th>
                    <th className="px-3 py-2">Papel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {platformMembers.map((m) => (
                    <tr key={m.user_id} className="bg-white">
                      <td className="px-3 py-2">{m.email}</td>
                      <td className="px-3 py-2">{m.full_name}</td>
                      <td className="px-3 py-2 font-medium">{m.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4">
            <h3 className="text-sm font-bold text-slate-800">Adicionar ou atualizar utilizador na empresa</h3>
            <p className="mt-1 text-xs text-slate-600">
              Cria o utilizador na base Fluxo (se não existir) e define o papel no tenant selecionado.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="E-mail" htmlFor="pm-email">
                <Input
                  id="pm-email"
                  type="email"
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  placeholder="colaborador@empresa.com"
                />
              </Field>
              <Field label="Nome completo" htmlFor="pm-name">
                <Input
                  id="pm-name"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="Nome para exibição"
                />
              </Field>
              <Field label="Papel" htmlFor="pm-role">
                <select
                  id="pm-role"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value)}
                >
                  <option value="owner">owner</option>
                  <option value="manager">manager</option>
                  <option value="analyst">analyst</option>
                  <option value="support">support</option>
                </select>
              </Field>
            </div>
            <Button
              type="button"
              className="mt-4"
              onClick={upsertPlatformMember}
              disabled={!token || !selectedPlatformTenantId}
            >
              Gravar membro
            </Button>
          </div>

          <div className="rounded-lg border border-brand-100 bg-brand-50/40 p-4">
            <h3 className="text-sm font-bold text-slate-800">Criar empresa + owner (uma operação)</h3>
            <p className="mt-1 text-xs text-slate-600">
              Para onboarding: o owner entra depois em <strong>web-next /entrada</strong> com o mesmo e-mail.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Slug (único)" htmlFor="pt-slug">
                <Input id="pt-slug" value={ptSlug} onChange={(e) => setPtSlug(e.target.value)} placeholder="minha-empresa" />
              </Field>
              <Field label="Nome da empresa" htmlFor="pt-name">
                <Input id="pt-name" value={ptName} onChange={(e) => setPtName(e.target.value)} placeholder="Nome visível" />
              </Field>
              <Field label="E-mail do owner" htmlFor="pt-oe">
                <Input
                  id="pt-oe"
                  type="email"
                  value={ptOwnerEmail}
                  onChange={(e) => setPtOwnerEmail(e.target.value)}
                />
              </Field>
              <Field label="Nome do owner" htmlFor="pt-on">
                <Input id="pt-on" value={ptOwnerName} onChange={(e) => setPtOwnerName(e.target.value)} />
              </Field>
            </div>
            <Button type="button" className="mt-4" onClick={createPlatformTenantWithOwner} disabled={!token}>
              Criar empresa e owner
            </Button>
          </div>
        </div>
      </Card>

      <SectionHeading
        title="Operação e monitorização"
        subtitle="Tickets globais, auditoria, custos de runs, KPIs do tenant, LLM e playbooks."
      />

      <Card id="tickets" title="Tickets" description="Fila global; ações enviam PATCH para a API.">
      {tickets.length === 0 ? (
        <EmptyState
          title="Nenhum ticket na lista"
          description='Carregue o painel com um token de admin válido para ver a fila.'
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Título</th>
                <th className="px-3 py-2.5">Prioridade</th>
                <th className="px-3 py-2.5">Tenant</th>
                <th className="px-3 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.map((ticket) => (
                <tr key={ticket.id} className="bg-white hover:bg-slate-50/80">
                  <td className="px-3 py-2.5">
                    <Badge tone={ticketStatusTone(ticket.status)}>{ticket.status}</Badge>
                  </td>
                  <td className="max-w-[220px] px-3 py-2.5 font-medium text-slate-900">
                    <span className="line-clamp-2">{ticket.title}</span>
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{ticket.priority}</td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-500">{ticket.tenant_id}</td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => updateTicketStatus(ticket.id, "in_progress")}
                      >
                        Em progresso
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => updateTicketStatus(ticket.id, "closed")}
                      >
                        Fechar
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>

      <Card id="auditoria" title="Audit logs" description="Últimos 50 eventos registrados na plataforma.">
      {logs.length === 0 ? (
        <EmptyState
          title="Nenhum log carregado"
          description="Os logs aparecem após carregar o painel com o token de admin."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Ação</th>
                <th className="px-3 py-2.5">Recurso</th>
                <th className="px-3 py-2.5">Tenant</th>
                <th className="px-3 py-2.5">Quando</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="bg-white hover:bg-slate-50/80">
                  <td className="px-3 py-2.5 font-medium text-slate-800">{log.action}</td>
                  <td className="px-3 py-2.5 text-slate-600">{log.resource_type}</td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-500">
                    {log.tenant_id ?? "global"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-500">
                    {log.created_at}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>

      <Card
      id="runs"
      title="Custos de agent runs"
      description="Execuções recentes do tenant e soma em reais (última carga)."
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-brand-100 bg-brand-50/60 px-4 py-3">
        <span className="text-sm font-medium text-slate-700">Custo total (R$)</span>
        <span className="text-2xl font-bold tabular-nums text-brand-800">{totalCostBrl.toFixed(2)}</span>
      </div>
      {runs.length === 0 ? (
        <EmptyState
          title="Nenhum run listado"
          description="Informe o tenant e use “Carregar runs do tenant” ou crie tasks pela integração."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Task</th>
                <th className="px-3 py-2.5">Custo (R$)</th>
                <th className="px-3 py-2.5">Criado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {runs.map((run) => (
                <tr key={run.id} className="bg-white hover:bg-slate-50/80">
                  <td className="px-3 py-2.5">
                    <Badge tone={runStatusTone(run.status)}>{run.status}</Badge>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-700">{run.agent_task_id}</td>
                  <td className="px-3 py-2.5 font-medium tabular-nums text-slate-900">
                    {Number(run.cost_brl).toFixed(2)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-500">{run.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>

      <Card id="ops" title="Ops summary (tenant)" description="Indicadores agregados do tenant selecionado.">
      {opsSummary ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { label: "Tickets abertos", value: opsSummary.open_tickets },
            { label: "Tickets em progresso", value: opsSummary.in_progress_tickets },
            { label: "Tasks em execução", value: opsSummary.running_tasks },
            { label: "Tasks enfileiradas", value: opsSummary.queued_tasks },
            { label: "Playbooks ativos", value: opsSummary.active_playbooks },
            { label: "Runs (24h)", value: opsSummary.recent_runs_24h },
            {
              label: "Custo 24h (R$)",
              value: Number(opsSummary.recent_cost_24h_brl).toFixed(2),
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 shadow-sm"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{item.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{item.value}</p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="Ops summary ainda não carregado"
          description='Use “KPIs + fallback chain” após informar o tenant e o token.'
        />
      )}
    </Card>

      <Card
      id="llm"
      title="Fallback chain (LLM)"
      description="Ordem de provedores/modelos quando o primário falha ou esgota quota."
    >
      {fallbackChain.length === 0 ? (
        <EmptyState
          title="Cadeia vazia ou não carregada"
          description="Carregue KPIs + fallback chain com um tenant válido."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">#</th>
                <th className="px-3 py-2.5">Provedor</th>
                <th className="px-3 py-2.5">Modelo</th>
                <th className="px-3 py-2.5">Ativo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fallbackChain.map((provider) => (
                <tr key={provider.id} className="bg-white hover:bg-slate-50/80">
                  <td className="px-3 py-2.5 font-mono text-xs">{provider.priority}</td>
                  <td className="px-3 py-2.5 font-medium text-slate-800">{provider.provider_key}</td>
                  <td className="px-3 py-2.5 text-slate-600">{provider.model}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={provider.is_active ? "success" : "neutral"}>
                      {provider.is_active ? "sim" : "não"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>

      <Card id="presets" title="Presets de playbook" description="Modelos genéricos para criar playbooks no tenant.">
      {presets.length === 0 ? (
        <EmptyState
          title="Nenhum preset disponível"
          description="Carregue KPIs + fallback chain para buscar presets da API."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Chave</th>
                <th className="px-3 py-2.5">Nome</th>
                <th className="px-3 py-2.5">Descrição</th>
                <th className="px-3 py-2.5 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {presets.map((preset) => (
                <tr key={preset.key} className="bg-white hover:bg-slate-50/80">
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{preset.key}</td>
                  <td className="px-3 py-2.5 font-medium text-slate-900">{preset.name}</td>
                  <td className="max-w-xs px-3 py-2.5 text-slate-600">
                    <span className="line-clamp-2">{preset.description}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => createPlaybookFromPreset(preset.key)}
                      disabled={!token || !tenantIdForRuns}
                    >
                      Criar playbook
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>

      <Card
      id="playbooks"
      title="Playbooks do tenant"
      description="Playbooks genéricos por setor/mercado; execução cria task no Fluxo."
    >
      {playbooks.length === 0 ? (
        <EmptyState
          title="Nenhum playbook listado"
          description="Carregue KPIs + fallback chain para buscar playbooks do tenant."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Nome</th>
                <th className="px-3 py-2.5">Setor / mercado</th>
                <th className="px-3 py-2.5">Agente</th>
                <th className="px-3 py-2.5">Ativo</th>
                <th className="px-3 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {playbooks.map((playbook) => (
                <tr key={playbook.id} className="bg-white hover:bg-slate-50/80">
                  <td className="px-3 py-2.5 font-medium text-slate-900">{playbook.name}</td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {playbook.sector ?? "genérico"} / {playbook.market_segment ?? "genérico"}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-700">
                    {playbook.agent_key}:{playbook.task_type}
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={playbook.is_active ? "success" : "neutral"}>
                      {playbook.is_active ? "ativo" : "inativo"}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button type="button" size="sm" onClick={() => runPlaybook(playbook.id)}>
                        Executar
                      </Button>
                      {playbook.is_active ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => disablePlaybook(playbook)}
                        >
                          Desativar
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>

      <SectionHeading
        title="Integração Paperclip ↔ Fluxo"
        subtitle="Task na API Python, wakeup no agente Paperclip, callback de run e configuração do plugin."
      />

      <Card
      id="paperclip"
      title="Integração Paperclip ↔ Fluxo (E2E)"
      description="Criar task, dispatch (wakeup), execução no Paperclip e callback de run."
    >
      <div className="space-y-4 text-sm leading-relaxed text-slate-600">
        <p>
          Fluxo: criar task → dispatch (wakeup) → Paperclip executa → callback de run. Configure{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            FLUXO_PAPERCLIP_AGENT_ID
          </code>{" "}
          na API, o UUID abaixo ou{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID
          </code>{" "}
          (pré-preenche e grava em{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">payload.paperclip.agent_id</code>
          ). Plugin de referência:{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            paperclip/packages/plugins/examples/plugin-fluxo-ai-bridge
          </code>
          . A última task criada no <strong className="text-slate-800">web-next</strong> (ou aqui) fica em{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            sessionStorage
          </code>{" "}
          para pré-preencher o <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">task_id</code>.
        </p>
      </div>

      <div className="mt-6 space-y-4">
        <Field label="Paperclip API base (referência)" htmlFor="paperclipApiBase">
          <Input
            id="paperclipApiBase"
            value={paperclipApiBase}
            onChange={(e) => setPaperclipApiBase(e.target.value)}
            placeholder="http://127.0.0.1:3101/api"
          />
        </Field>
        <Field
          label="Paperclip agent UUID"
          htmlFor="paperclipAgentId"
          hint="Opcional se FLUXO_PAPERCLIP_AGENT_ID estiver na API. Pode usar NEXT_PUBLIC_FLUXO_PAPERCLIP_AGENT_ID no .env.local (ver .env.example)."
        >
          <Input
            id="paperclipAgentId"
            value={paperclipAgentId}
            onChange={(e) => setPaperclipAgentId(e.target.value)}
            placeholder="uuid do agente no Paperclip"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="agent_key (task Fluxo)" htmlFor="agentKeyForTask">
            <Input
              id="agentKeyForTask"
              value={agentKeyForTask}
              onChange={(e) => setAgentKeyForTask(e.target.value)}
            />
          </Field>
          <Field label="task_type (task Fluxo)" htmlFor="taskTypeForTask">
            <Input
              id="taskTypeForTask"
              value={taskTypeForTask}
              onChange={(e) => setTaskTypeForTask(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Última task_id criada" htmlFor="integrationTaskId">
          <Input
            id="integrationTaskId"
            value={integrationTaskId}
            onChange={(e) => setIntegrationTaskId(e.target.value)}
            placeholder="preenchido ao criar task"
          />
        </Field>
        <Button type="button" variant="outline" onClick={importTaskIdFromSharedSession}>
          Importar última task da sessão (web-next / admin)
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={createFluxoAgentTask} disabled={!token || !tenantIdForRuns}>
            1) Criar task no Fluxo
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={dispatchTaskToPaperclip}
            disabled={!token || !integrationTaskId}
          >
            2) Dispatch → Paperclip
          </Button>
        </div>
        <Field
          label="Callback API key (snippet)"
          htmlFor="callbackKeyForSnippet"
          hint="Só para gerar texto localmente; não é enviada ao servidor neste formulário."
        >
          <Input
            id="callbackKeyForSnippet"
            type="password"
            value={callbackKeyForSnippet}
            onChange={(e) => setCallbackKeyForSnippet(e.target.value)}
            placeholder="mesmo valor de FLUXO_PAPERCLIP_CALLBACK_API_KEY"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={generateCallbackSnippet}>
            3) Gerar snippet cURL
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              copyIntegrationText(callbackSnippet, "Gere o snippet antes (passo 3).", "Copiado: cURL de callback")
            }
          >
            Copiar cURL
          </Button>
        </div>
        <Textarea
          readOnly
          rows={12}
          value={callbackSnippet}
          placeholder="Clique em “Gerar snippet”…"
          className="min-h-[12rem] text-xs"
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={generatePluginInstanceJson}>
            4) Gerar JSON da instância do plugin
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              copyIntegrationText(pluginConfigSnippet, "Gere o JSON antes (passo 4).", "Copiado: JSON do plugin")
            }
          >
            Copiar JSON
          </Button>
        </div>
        <p className="text-xs text-slate-600">
          Use no Paperclip após instalar{" "}
          <code className="rounded bg-slate-100 px-1 font-mono">@paperclipai/plugin-fluxo-ai-bridge</code>.{" "}
          <code className="rounded bg-slate-100 px-1 font-mono">autoCallbackOnQueued: true</code> envia{" "}
          <code className="rounded bg-slate-100 px-1 font-mono">running</code> ao enfileirar — exige tabela{" "}
          <code className="rounded bg-slate-100 px-1 font-mono">agent_run_idempotency</code> (
          <code className="rounded bg-slate-100 px-1 font-mono">GET {api()}/health/db</code>).
        </p>
        <Textarea
          readOnly
          rows={14}
          value={pluginConfigSnippet}
          placeholder='Clique em “4) Gerar JSON…”'
          className="min-h-[14rem] text-xs"
        />
        {integrationStatus.trim() ? (
          <StatusBanner message={integrationStatus} tone={inferStatusTone(integrationStatus)} />
        ) : null}
      </div>
    </Card>

      <SectionHeading
        title="Conhecimento e evolução"
        subtitle="O que é por tenant vs global; documentação e skills do repositório."
      />

      <Card
        id="agent-evolucao"
        title="Conhecimento da plataforma e evolução dos agentes"
        description="Visão operacional: o que fica por tenant, o que é global, e como melhorar continuamente sem misturar dados entre clientes."
      >
        <div className="space-y-4 text-sm leading-relaxed text-slate-600">
          <p>
            <strong className="text-slate-800">Por empresa (tenant):</strong> documentos para RAG, livro de caixa, títulos,
            tarefas e runs de agente ficam <strong className="text-slate-800">isolados</strong> por{" "}
            <code className="rounded bg-slate-100 px-1 font-mono text-xs">tenant_id</code>. Esse é o “aprendizado”
            disponível hoje: mais dados corretos e políticas internas indexadas → melhor contexto nas próximas tarefas.
          </p>
          <p>
            <strong className="text-slate-800">Global (plataforma):</strong> presets de playbook na API, plugins Paperclip
            (bridge, leitura tesouraria, conciliação), skills em{" "}
            <code className="rounded bg-slate-100 px-1 font-mono text-xs">.agents</code> /{" "}
            <code className="rounded bg-slate-100 px-1 font-mono text-xs">.cursor</code>. A evolução aqui é por{" "}
            <strong className="text-slate-800">release</strong>, revisão de engenharia e auditoria.
          </p>
          <p>
            <strong className="text-slate-800">Neste painel:</strong> use <strong>Presets</strong> para propagar modelos
            genéricos ao tenant; <strong>Playbooks</strong> para instruções estáveis; <strong>Runs</strong> e{" "}
            <strong>Auditoria</strong> para ver falhas e custos; <strong>Paperclip</strong> para E2E com orquestração
            externa.
          </p>
          <ul className="list-inside list-disc space-y-1.5 border-l-2 border-brand-200 pl-4 text-slate-700">
            <li>
              Stack local unificada: script{" "}
              <code className="rounded bg-slate-100 px-1 font-mono text-xs">scripts/fluxo-local-full-stack.ps1</code> ou{" "}
              <code className="rounded bg-slate-100 px-1 font-mono text-xs">Fluxo-Full-Stack.cmd</code>
            </li>
            <li>Documentação: repositório → docs/operations/fluxo-paperclip-full-stack.md</li>
            <li>Arquitetura de conhecimento: docs/architecture/agent-knowledge-platform-evolution.md</li>
            <li>
              Skill agentes: <code className="rounded bg-slate-100 px-1 font-mono text-xs">.agents/skills/fluxo-paperclip-stack</code>
            </li>
          </ul>
          <p className="text-xs text-slate-500">
            Modelos de reforço automático cruzando utilizadores ou treino global com PII não fazem parte do núcleo atual —
            exigiriam ADR, consentimento e governança. Até lá, trate “IA que aprende” como{" "}
            <strong className="text-slate-600">dados e documentos da própria empresa + playbooks versionados</strong>.
          </p>
        </div>
      </Card>
    </AdminShell>
  );
}

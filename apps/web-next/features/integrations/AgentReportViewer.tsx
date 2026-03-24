"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { listAgentRuns, listAgentTasks } from "../../lib/domain/agents/client";
import type { AgentRunListItem, AgentTaskListItem } from "../../lib/domain/agents/types";
import { formatBrlCompact } from "../../lib/format-brl";
import { extractAgentRunReport } from "./agent-run-format";
import { AgentRunMarkdown } from "./AgentRunMarkdown";

function shortId(id: string): string {
  if (!id || id.length < 10) return id;
  return `${id.slice(0, 8)}…`;
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("complete") || s === "succeeded" || s === "ok") return "text-emerald-700 bg-emerald-50";
  if (s.includes("fail") || s.includes("error")) return "text-rose-700 bg-rose-50";
  if (s.includes("run") || s === "pending" || s === "queued") return "text-amber-800 bg-amber-50";
  return "text-slate-700 bg-slate-100";
}

export type AgentReportViewerProps = {
  apiBase: string;
  tenantId: string;
  token: string;
  refreshTick?: number;
  /** Pré-seleciona a última run desta tarefa quando os dados chegam. */
  sessionTaskId?: string;
};

export function AgentReportViewer({ apiBase, tenantId, token, refreshTick = 0, sessionTaskId }: AgentReportViewerProps) {
  const [tasks, setTasks] = useState<AgentTaskListItem[]>([]);
  const [runs, setRuns] = useState<AgentRunListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Falha só na lista de runs (tarefas podem ter carregado). */
  const [runsWarning, setRunsWarning] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState<string | "all">("all");
  const [showRaw, setShowRaw] = useState(false);

  const load = useCallback(async () => {
    if (!tenantId || !token) return;
    setLoading(true);
    setError(null);
    setRunsWarning(null);
    try {
      const [tRes, rRes] = await Promise.all([
        listAgentTasks(apiBase, tenantId, token, { limit: 25 }),
        listAgentRuns(apiBase, tenantId, token, { limit: 40 }),
      ]);
      if (!tRes.ok) {
        if (tRes.status === 403 || tRes.status === 401) {
          setError("permission");
          setTasks([]);
          setRuns([]);
        } else {
          setError(tRes.message || `Erro ${tRes.status}`);
          setTasks([]);
          setRuns([]);
        }
        return;
      }
      setTasks(Array.isArray(tRes.data) ? tRes.data : []);
      setError(null);
      if (rRes.ok) {
        setRuns(Array.isArray(rRes.data) ? rRes.data : []);
      } else {
        setRuns([]);
        setRunsWarning(rRes.message || `Não foi possível listar resultados (HTTP ${rRes.status}).`);
      }
    } catch (e) {
      console.error("[AgentReportViewer] load", e);
      const raw = e instanceof Error ? e.message : String(e);
      const hint =
        /failed to fetch|networkerror|load failed/i.test(raw)
          ? " Verifique se a API está no ar e se o CORS na API inclui este origin (reinicie a API após atualizar FLUXO_CORS_ORIGINS)."
          : "";
      setError(`${raw}${hint}`);
      setTasks([]);
      setRuns([]);
    } finally {
      setLoading(false);
    }
  }, [apiBase, tenantId, token]);

  useEffect(() => {
    void load();
  }, [load, refreshTick]);

  const runsFiltered = useMemo(() => {
    if (taskFilter === "all") return runs;
    return runs.filter((r) => r.agent_task_id === taskFilter);
  }, [runs, taskFilter]);

  const selectedRun = useMemo(
    () => (selectedRunId ? runs.find((r) => r.id === selectedRunId) : null),
    [runs, selectedRunId],
  );

  /** Quando chegam dados novos: manter seleção ou aplicar sessão / último resultado. */
  useEffect(() => {
    if (!runs.length) {
      setSelectedRunId(null);
      return;
    }
    if (selectedRunId && runs.some((r) => r.id === selectedRunId)) return;

    const sid = sessionTaskId?.trim();
    if (sid) {
      const forSession = runs.filter((r) => r.agent_task_id === sid);
      setTaskFilter(sid);
      if (forSession.length) {
        const latest = [...forSession].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        )[0]!;
        setSelectedRunId(latest.id);
      } else {
        setSelectedRunId(null);
      }
      return;
    }

    const latest = [...runs].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]!;
    setSelectedRunId(latest?.id ?? null);
  }, [runs, sessionTaskId, selectedRunId]);

  const report = selectedRun ? extractAgentRunReport(selectedRun.output) : null;
  const looksLikeMd =
    report &&
    (report.body.startsWith("#") ||
      report.body.includes("\n##") ||
      report.body.includes("\n# ") ||
      report.body.includes("\n- ") ||
      report.body.includes("**"));

  async function copyReport() {
    if (!report) return;
    const text = [report.title ? `# ${report.title}\n` : "", report.body].join("\n").trim();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
  }

  if (!token || !tenantId) return null;

  if (error === "permission") {
    return (
      <Card
        title="Resultados dos pedidos"
        description="Precisa de permissão para ver tarefas e resultados nesta empresa (ação agents:manage ou função adequada)."
      >
        <p className="text-sm text-slate-600">Contacte um administrador se precisar de acesso ao histórico.</p>
      </Card>
    );
  }

  return (
    <Card
      id="relatorio-agentes"
      title="Resultados dos pedidos"
      description="Aqui vê as análises devolvidas pelo assistente. À esquerda escolhe o pedido e a resposta; à direita lê o texto completo. Atualiza sozinho de poucos em poucos segundos ou quando toca em «Atualizar»."
    >
      {error && error !== "permission" ? <p className="mb-3 text-sm text-rose-700">{error}</p> : null}
      {runsWarning ? (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950">{runsWarning}</p>
      ) : null}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="w-full shrink-0 space-y-3 lg:max-w-[min(100%,22rem)]">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              {loading ? "A sincronizar…" : "Atualizar"}
            </Button>
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="font-medium">Análise sobre o pedido:</span>
              <select
                className="max-w-[12rem] rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                value={taskFilter}
                onChange={(e) => {
                  const v = e.target.value;
                  setTaskFilter(v as typeof taskFilter);
                  if (v !== "all") {
                    const first = runs.filter((r) => r.agent_task_id === v).sort(
                      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
                    )[0];
                    setSelectedRunId(first?.id ?? null);
                  }
                }}
              >
                <option value="all">Todos</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {shortId(t.id)} · {(t.task_type ?? "").slice(0, 28)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Respostas recebidas</p>
          {loading && !runs.length ? (
            <p className="text-xs text-slate-500">A sincronizar com a API…</p>
          ) : null}
          {!loading && runsFiltered.length === 0 && tasks.length > 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-3 py-4 text-xs leading-relaxed text-slate-600">
              O seu pedido já foi enviado; ainda não há resposta para mostrar. Quando o assistente concluir, o texto aparece aqui. Enquanto espera, pode
              carregar um <strong className="font-semibold text-slate-700">exemplo</strong> no cartão verde «Ver um exemplo de resposta» logo abaixo.
            </p>
          ) : null}
          {!loading && runsFiltered.length === 0 && tasks.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-3 py-4 text-xs leading-relaxed text-slate-600">
              Ainda não há pedidos nesta empresa. Desça à secção <strong className="font-semibold text-slate-700">«Enviar pedido»</strong> para começar.
            </p>
          ) : null}
          {runsFiltered.length > 0 ? (
            <ul className="max-h-[min(55vh,28rem)] space-y-2 overflow-y-auto pr-1">
              {runsFiltered.map((r) => {
                const preview = extractAgentRunReport(r.output).body.slice(0, 120).replace(/\n/g, " ");
                const active = r.id === selectedRunId;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRunId(r.id);
                        setTaskFilter(r.agent_task_id);
                      }}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                        active
                          ? "border-brand-400 bg-brand-50/90 shadow-sm"
                          : "border-slate-100 bg-white/95 hover:border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-slate-500">{shortId(r.id)}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase ${statusTone(r.status)}`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-700">{preview || "—"}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {new Date(r.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} ·{" "}
                        {formatBrlCompact(r.cost_brl)}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <div className="min-h-[min(60vh,32rem)] flex-1 rounded-xl border border-slate-200 bg-white p-4 shadow-inner">
          {!selectedRun || !report ? (
            <div className="flex h-full min-h-[12rem] flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
              <p className="font-medium text-slate-600">Leitura da análise</p>
              <p className="max-w-md text-xs leading-relaxed">
                {runsFiltered.length === 0
                  ? "Quando houver respostas à esquerda, o texto completo aparece aqui."
                  : "Toque numa resposta à esquerda para ler o relatório completo."}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="min-w-0">
                  {report.title ? (
                    <h3 className="text-lg font-bold leading-tight text-slate-900">{report.title}</h3>
                  ) : (
                    <h3 className="text-lg font-bold leading-tight text-slate-900">Resultado do assistente</h3>
                  )}
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Run {shortId(selectedRun.id)} · Task {shortId(selectedRun.agent_task_id)} · {selectedRun.status}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void copyReport()}>
                    Copiar texto
                  </Button>
                  <Button type="button" variant={showRaw ? "primary" : "outline"} size="sm" onClick={() => setShowRaw((v) => !v)}>
                    {showRaw ? "Ver formato" : "Ver JSON"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-brand-800"
                    onClick={() => document.getElementById("pedido-refinar")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  >
                    Refinar pedido
                  </Button>
                </div>
              </div>

              <div className="mt-4 max-h-[min(55vh,36rem)] overflow-y-auto pr-1">
                {showRaw ? (
                  <pre className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-800">
                    {report.rawJson}
                  </pre>
                ) : looksLikeMd ? (
                  <AgentRunMarkdown source={report.body} />
                ) : (
                  <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{report.body}</div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

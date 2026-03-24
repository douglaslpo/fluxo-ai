"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { cn } from "../../lib/cn";
import { listAgentRuns, listAgentTasks } from "../../lib/domain/agents/client";
import type { AgentRunListItem, AgentTaskListItem } from "../../lib/domain/agents/types";
import { loadFluxoSession, saveFluxoSession } from "../../lib/session";
import { formatBrlCompact } from "../../lib/format-brl";

function shortId(id: string): string {
  if (!id || id.length < 10) return id;
  return `${id.slice(0, 8)}…`;
}

function runOutputPreview(output: Record<string, unknown>): string {
  const pick = (k: string) => {
    const v = output[k];
    if (typeof v === "string" && v.trim()) return v.trim().slice(0, 220);
    return null;
  };
  const order = ["summary", "message", "text", "markdown", "result", "body"];
  for (const k of order) {
    const s = pick(k);
    if (s) return s;
  }
  try {
    const raw = JSON.stringify(output);
    if (raw.length > 2 && raw !== "{}") return raw.slice(0, 200) + (raw.length > 200 ? "…" : "");
  } catch {
    /* ignore */
  }
  return "—";
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("complete") || s === "succeeded" || s === "ok") return "text-emerald-700 bg-emerald-50";
  if (s.includes("fail") || s.includes("error")) return "text-rose-700 bg-rose-50";
  if (s.includes("run") || s === "pending" || s === "queued") return "text-amber-800 bg-amber-50";
  return "text-slate-700 bg-slate-100";
}

export type AgentIntegrationsHomeCardProps = {
  apiBase: string;
  tenantId: string;
  token: string;
  /** Incrementado pelo painel ao clicar «Atualizar» — recarrega tarefas/runs. */
  refreshTick?: number;
};

/**
 * Painel compacto: últimas tarefas e runs de agentes na API Fluxo,
 * com atalhos para integrações e copiloto.
 */
export function AgentIntegrationsHomeCard({ apiBase, tenantId, token, refreshTick = 0 }: AgentIntegrationsHomeCardProps) {
  const [tasks, setTasks] = useState<AgentTaskListItem[]>([]);
  const [runs, setRuns] = useState<AgentRunListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastTaskFromSession, setLastTaskFromSession] = useState("");

  const load = useCallback(async () => {
    if (!tenantId || !token) return;
    setLoading(true);
    setError(null);
    const [tRes, rRes] = await Promise.all([
      listAgentTasks(apiBase, tenantId, token, { limit: 5 }),
      listAgentRuns(apiBase, tenantId, token, { limit: 4 }),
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
    } else {
      setTasks(Array.isArray(tRes.data) ? tRes.data : []);
      setError(null);
    }
    if (tRes.ok) {
      if (rRes.ok) setRuns(Array.isArray(rRes.data) ? rRes.data : []);
      else setRuns([]);
    }
    setLoading(false);
  }, [apiBase, tenantId, token]);

  useEffect(() => {
    const s = loadFluxoSession();
    setLastTaskFromSession(s.lastAgentTaskId?.trim() ?? "");
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshTick]);

  if (!token || !tenantId) return null;

  if (error === "permission") {
    return (
      <div className="mt-4 rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 to-white px-4 py-4 text-sm text-slate-700 shadow-sm print:hidden">
        <p className="font-semibold text-slate-900">Agentes e automações</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Sem permissão para ver o histórico de tarefas nesta empresa. Um administrador pode conceder a função
          adequada (ex.: <strong>owner</strong> ou <strong>manager</strong>) ou a ação{" "}
          <code className="rounded bg-slate-200 px-1 text-[11px]">agents:manage</code> conforme a política da org.
        </p>
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{`Atalhos — não dependem`}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link
            href="/fluxo-real-ia"
            className={cn(
              "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50",
            )}
          >
            Caixa + IA
          </Link>
          <Link
            href="/fluxo-projetado-ia"
            className={cn(
              "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50",
            )}
          >
            Projeção + IA
          </Link>
          <Link
            href="/agentes"
            className={cn(
              "inline-flex items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700",
            )}
          >
            Integrações
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50/80 to-white px-4 py-4 shadow-sm print:hidden">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-brand-800/80">Automação e IA</p>
          <h3 className="text-base font-bold text-slate-900">Tarefas e resultados no Fluxo</h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
            Quando criar um pedido em Integrações e o assistente devolver o resultado, o resumo aparece abaixo. Use{" "}
            <strong>Caixa + IA</strong> para o fluxo guiado com os seus números.
          </p>
        </div>
        <div className="flex flex-col items-stretch gap-2 sm:items-end">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "A atualizar…" : "Atualizar lista"}
          </button>
          <div className="flex flex-wrap justify-end gap-2">
          <Link
            href="/agentes"
            className={cn(
              "inline-flex items-center justify-center rounded-lg text-xs font-semibold transition-colors",
              "bg-brand-600 px-3 py-1.5 text-white shadow-sm hover:bg-brand-700",
            )}
          >
            Integrações
          </Link>
          <Link
            href="/fluxo-real-ia"
            className={cn(
              "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50",
            )}
          >
            Caixa + IA
          </Link>
          <Link
            href="/fluxo-projetado-ia"
            className={cn(
              "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50",
            )}
          >
            Projeção + IA
          </Link>
          </div>
        </div>
      </div>

      {lastTaskFromSession ? (
        <p className="mt-3 text-[11px] text-slate-600">
          Última tarefa na sessão: <span className="font-mono font-semibold">{shortId(lastTaskFromSession)}</span> —{" "}
          <button
            type="button"
            className="font-semibold text-brand-700 underline-offset-2 hover:underline"
            onClick={() => {
              saveFluxoSession({ lastAgentTaskId: "" });
              setLastTaskFromSession("");
            }}
          >
            limpar
          </button>
        </p>
      ) : null}

      {error && error !== "permission" ? (
        <p className="mt-2 text-xs text-rose-700">{error}</p>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Últimas tarefas</p>
          {loading ? <p className="mt-2 text-xs text-slate-500">A carregar…</p> : null}
          {!loading && tasks.length === 0 && !error ? (
            <p className="mt-2 text-xs text-slate-500">
              Ainda não há tarefas.{" "}
              <Link href="/agentes" className="font-semibold text-brand-700 hover:underline">
                Abrir integrações
              </Link>{" "}
              e use <strong>Criar pedido e notificar o assistente</strong>.
            </p>
          ) : null}
          <ul className="mt-2 space-y-2">
            {tasks.map((t) => (
              <li
                key={t.id}
                className="rounded-lg border border-slate-100 bg-white/90 px-3 py-2 text-xs shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-mono text-[11px] text-slate-600">{shortId(t.id)}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${statusTone(t.status)}`}
                  >
                    {t.status}
                  </span>
                </div>
                <p className="mt-1 text-slate-800">
                  <span className="font-semibold">{t.task_type ?? "—"}</span>
                  <span className="text-slate-400"> · </span>
                  <span className="text-slate-600">{t.agent_key}</span>
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {new Date(t.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} ·{" "}
                  {t.total_runs} run(s) · custo acumulado {formatBrlCompact(t.total_cost_brl)} {t.currency}
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Últimos resultados (runs)</p>
          {!loading && runs.length === 0 && tasks.length > 0 ? (
            <p className="mt-2 text-xs text-slate-500">
              Ainda sem runs registados. Após o callback ou o executor gravar o run, o resumo aparece aqui.
            </p>
          ) : null}
          {!loading && runs.length === 0 && tasks.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">—</p>
          ) : null}
          <ul className="mt-2 space-y-2">
            {runs.map((r) => (
              <li
                key={r.id}
                className="rounded-lg border border-slate-100 bg-white/90 px-3 py-2 text-xs shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-600">
                    Task <span className="font-mono">{shortId(r.agent_task_id)}</span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${statusTone(r.status)}`}
                  >
                    {r.status}
                  </span>
                </div>
                <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-slate-800">{runOutputPreview(r.output)}</p>
                <p className="mt-1 text-[10px] text-slate-500">
                  {new Date(r.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} ·{" "}
                  {formatBrlCompact(r.cost_brl)} {r.currency}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="mt-3 text-[10px] leading-snug text-slate-500">
        No início da app o painel atualiza ao carregar; em Integrações também pode usar <strong>Atualizar</strong>. O
        código do executor pode guardar-se na página ou na variável{" "}
        <code className="rounded bg-slate-100 px-1">FLUXO_PAPERCLIP_AGENT_ID</code> na API (configuração de servidor).
      </p>
    </div>
  );
}

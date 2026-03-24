"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { InfoTip } from "../../components/ui/info-tip";
import { NativeSelect } from "../../components/ui/native-select";
import { getCashProjection } from "../../lib/domain/cash-projection";
import type { CashProjection } from "../../lib/domain/cash-projection/types";
import { getCashForecast, listCashForecasts } from "../../lib/domain/forecasts";
import type { CashForecastDetail, CashForecastSummary } from "../../lib/domain/forecasts";
import { bearerHeaders } from "../../lib/domain/http-result";
import { formatBrlCompact } from "../../lib/format-brl";
import { triggerPrintLiquiditySummary } from "../../lib/fluxo-print-summary";
import { AgentIntegrationsHomeCard } from "../integrations/AgentIntegrationsHomeCard";

type TenantRow = { id: string; name: string; slug: string };

function snapshotDecimal(snapshot: Record<string, unknown>, key: string): number | null {
  const v = snapshot[key];
  if (typeof v === "string") {
    const n = Number.parseFloat(v);
    return Number.isFinite(n) ? n : null;
  }
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return null;
}

/** Variação com sinal visível (+ / −) para leigos. */
function formatSignedDeltaBrl(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const core = formatBrlCompact(Math.abs(n));
  if (core === "—") return "—";
  if (n > 0) return `+${core}`;
  if (n < 0) return `−${core}`;
  return formatBrlCompact(0);
}

type Health = "calm" | "watch" | "tight";

function liquidityHealth(indicative: number, payablesHorizon: number): Health {
  if (!Number.isFinite(indicative)) return "watch";
  if (indicative >= 0) return "calm";
  if (payablesHorizon <= 0) return "tight";
  const ratio = indicative / payablesHorizon;
  if (ratio > -0.35) return "watch";
  return "tight";
}

const healthCopy: Record<Health, { label: string; tone: string; bar: string }> = {
  calm: { label: "Liquidez: dentro do esperado", tone: "text-emerald-800", bar: "bg-emerald-500" },
  watch: { label: "Liquidez: merece atenção", tone: "text-amber-800", bar: "bg-amber-500" },
  tight: { label: "Liquidez: cenário apertado", tone: "text-rose-800", bar: "bg-rose-500" },
};

function PipelineStage({
  href,
  title,
  accentClass,
  big,
  small,
}: {
  href: string;
  title: string;
  accentClass: string;
  big: string;
  small: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-[7.5rem] flex-1 flex-col items-center rounded-2xl border border-slate-200/90 bg-white px-3 py-4 text-center shadow-sm transition hover:border-brand-200 hover:shadow-md print:break-inside-avoid sm:min-w-[8.5rem]"
    >
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{title}</span>
      <span className={`mt-2 text-lg font-bold tabular-nums sm:text-xl ${accentClass}`}>{big}</span>
      <span className="mt-1 max-w-[9rem] text-[11px] leading-snug text-slate-500">{small}</span>
      <span className="mt-2 text-[10px] font-semibold text-brand-600 opacity-0 transition group-hover:opacity-100 print:hidden">
        Ver detalhe ↓
      </span>
    </Link>
  );
}

function KpiChip({
  value,
  label,
  hint,
  tooltip,
  tone = "brand",
}: {
  value: string;
  label: string;
  hint?: string;
  /** Explicação curta para quem não é financeiro (botão “i”). */
  tooltip?: string;
  tone?: "brand" | "slate" | "emerald" | "rose";
}) {
  const bar =
    tone === "emerald"
      ? "bg-emerald-400"
      : tone === "rose"
        ? "bg-rose-400"
        : tone === "slate"
          ? "bg-slate-300"
          : "bg-brand-400";
  return (
    <div className="flex min-w-[6.5rem] flex-1 flex-col rounded-xl border border-slate-100 bg-white px-3 py-3 shadow-sm">
      <span className="text-lg font-bold tabular-nums text-slate-900 sm:text-xl">{value}</span>
      <div className="mt-0.5 flex items-center gap-1">
        <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</span>
        {tooltip ? <InfoTip label={label} text={tooltip} /> : null}
      </div>
      {hint ? <span className="mt-0.5 text-[10px] text-slate-400">{hint}</span> : null}
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100 print:hidden">
        <div className={`h-full w-3/4 rounded-full ${bar}`} />
      </div>
    </div>
  );
}

export type HomeLiquidityDashboardProps = {
  apiBase: string;
  /** Só preenchido quando o tenant foi validado contra `GET /v1/tenants/my` do utilizador. */
  tenantId: string;
  token: string;
  /** False até completar o primeiro carregamento da lista de empresas do utilizador (evita dados com tenant obsoleto). */
  tenantBootstrapDone?: boolean;
};

/**
 * Painel tipo “funil” adaptado ao domínio de caixa: leitura em 4 passos + KPIs.
 * Dados sempre do tenant atual (API já isola por tenant_id).
 */
export function HomeLiquidityDashboard({
  apiBase,
  tenantId,
  token,
  tenantBootstrapDone = true,
}: HomeLiquidityDashboardProps) {
  const [projection, setProjection] = useState<CashProjection | null>(null);
  const [savedForecasts, setSavedForecasts] = useState<CashForecastSummary[]>([]);
  const [compareForecastId, setCompareForecastId] = useState("");
  const [compareDetail, setCompareDetail] = useState<CashForecastDetail | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [tenantLabel, setTenantLabel] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const refresh = useCallback(async () => {
    if (!tenantId || !token) return;
    setLoading(true);
    setError(null);
    try {
      const [projRes, listRes] = await Promise.all([
        getCashProjection(apiBase, tenantId, token, 30),
        listCashForecasts(apiBase, tenantId, token, 12),
      ]);
      if (!projRes.ok) {
        setError("Não foi possível carregar o resumo. Confirme o servidor e permissões.");
        setProjection(null);
        return;
      }
      setProjection(projRes.data);
      if (listRes.ok) setSavedForecasts(listRes.data);
      else setSavedForecasts([]);
      setRefreshTick((t) => t + 1);
    } finally {
      setLoading(false);
    }
  }, [apiBase, tenantId, token]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!token || !tenantId || !compareForecastId) {
      setCompareDetail(null);
      return;
    }
    let cancelled = false;
    setCompareLoading(true);
    (async () => {
      const d = await getCashForecast(apiBase, tenantId, token, compareForecastId);
      if (cancelled) return;
      setCompareDetail(d.ok ? d.data : null);
      setCompareLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [compareForecastId, apiBase, tenantId, token, refreshTick]);

  useEffect(() => {
    if (!token || !tenantId) {
      setTenantLabel("");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`${apiBase}/v1/tenants/my`, { headers: bearerHeaders(token) });
        if (!r.ok || cancelled) return;
        const list = (await r.json()) as TenantRow[];
        const t = list.find((x) => x.id === tenantId);
        if (!cancelled) setTenantLabel(t?.name ?? "");
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase, token, tenantId]);

  useEffect(() => {
    if (!compareForecastId) return;
    if (savedForecasts.length === 0) return;
    if (!savedForecasts.some((f) => f.id === compareForecastId)) setCompareForecastId("");
  }, [savedForecasts, compareForecastId]);

  if (!token) {
    return (
      <section
        id="painel-liquidez"
        className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 sm:px-6 scroll-mt-28"
        aria-label="Resumo da liquidez"
      >
        <div className="mb-4 hidden border-b border-slate-300 pb-3 text-center print:block">
          <p className="text-base font-bold text-slate-900">Fluxo AI — Resumo de liquidez</p>
          <p className="mt-1 text-xs text-slate-600">
            Inicie sessão e escolha a empresa nesta página para ver os números no ecrã.
          </p>
          <p className="mt-2 text-[10px] text-slate-500">
            Emitido em{" "}
            {new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
          </p>
        </div>
        <p className="text-center text-sm font-semibold text-slate-700 print:hidden">Resumo da sua liquidez</p>
        <p className="mx-auto mt-2 max-w-md text-center text-xs text-slate-500 print:hidden">
          Depois de entrar e escolher a empresa, aparece aqui um painel simples — como um funil de leitura: caixa,
          títulos e o que os próximos dias sugerem.
        </p>
        <div className="mx-auto mt-5 flex max-w-lg flex-wrap justify-center gap-2 opacity-60 print:hidden">
          {["Caixa", "A receber", "A pagar", "Próximos dias"].map((label) => (
            <span
              key={label}
              className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-400"
            >
              {label}
            </span>
          ))}
        </div>
      </section>
    );
  }

  if (!tenantBootstrapDone) {
    return (
      <section
        id="painel-liquidez"
        className="scroll-mt-28 rounded-2xl border border-slate-200/90 bg-white px-4 py-8 shadow-sm sm:px-6"
        aria-label="A carregar empresas"
      >
        <p className="text-center text-sm font-medium text-slate-600">A carregar empresas do seu utilizador…</p>
        <p className="mx-auto mt-2 max-w-md text-center text-xs text-slate-500">
          O tenant ativo só é aplicado depois de confirmar o acesso em <strong>GET /v1/tenants/my</strong>.
        </p>
      </section>
    );
  }

  if (!tenantId) {
    return (
      <section
        id="painel-liquidez"
        className="scroll-mt-28 rounded-2xl border border-amber-200/90 bg-amber-50/60 px-4 py-6 shadow-sm sm:px-6"
        aria-label="Sem empresa ativa"
      >
        <p className="text-center text-sm font-semibold text-amber-950">Nenhuma empresa ativa para este utilizador</p>
        <p className="mx-auto mt-2 max-w-md text-center text-xs text-amber-900/90">
          O utilizador autenticado não tem nenhum tenant em <code className="rounded bg-amber-100 px-1 text-[11px]">/v1/tenants/my</code>.
          Peça a um administrador para o associar a uma empresa ou{" "}
          <Link href="/entrada" className="font-semibold text-brand-800 underline">
            abra Conta e empresa
          </Link>
          .
        </p>
      </section>
    );
  }

  const ind = projection ? Number.parseFloat(projection.indicative_net_with_horizon) : NaN;
  const apH = projection ? Number.parseFloat(projection.payables_due_within_horizon) : 0;
  const health = liquidityHealth(ind, apH);
  const h = healthCopy[health];

  const net = projection?.cashbook_net_balance ?? "0";
  const netN = Number.parseFloat(net);
  const netTone = netN >= 0 ? "text-emerald-700" : "text-rose-700";

  const snap = compareDetail?.snapshot ?? null;
  const savedIndicative = snap ? snapshotDecimal(snap, "indicative_net_with_horizon") : null;
  const savedNet = snap ? snapshotDecimal(snap, "cashbook_net_balance") : null;
  const deltaInd =
    savedIndicative !== null && Number.isFinite(ind) ? ind - savedIndicative : null;
  const deltaNet =
    savedNet !== null && Number.isFinite(netN) ? netN - savedNet : null;
  const snapHorizon =
    snap && typeof snap.horizon_days === "number" && Number.isFinite(snap.horizon_days)
      ? snap.horizon_days
      : compareDetail?.horizon_days ?? null;
  const horizonMismatch =
    projection && snapHorizon !== null && snapHorizon !== projection.horizon_days
      ? `O cenário foi guardado com ${snapHorizon} dias; esta leitura usa ${projection.horizon_days} dias.`
      : null;
  let snapAsOfLabel: string | null = null;
  if (snap?.as_of != null) {
    const raw = snap.as_of;
    const d = typeof raw === "string" ? new Date(raw) : raw instanceof Date ? raw : null;
    if (d && !Number.isNaN(d.getTime())) {
      snapAsOfLabel = d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    }
  }

  return (
    <section
      id="painel-liquidez"
      className="scroll-mt-28 rounded-2xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/90 p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 hidden border-b border-slate-400 pb-3 print:block">
        <p className="text-lg font-bold text-slate-900">Fluxo AI — Resumo de liquidez</p>
        <p className="text-sm font-semibold text-slate-800">{tenantLabel || "Empresa ativa"}</p>
        <p className="mt-1 text-xs text-slate-600">
          {projection ? (
            <>
              Referência dos dados:{" "}
              {(() => {
                const d = new Date(projection.as_of);
                return Number.isNaN(d.getTime())
                  ? "—"
                  : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
              })()}{" "}
              ·{" "}
            </>
          ) : null}
          Emitido em {new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
        </p>
        <p className="mt-2 text-[10px] leading-snug text-slate-500">
          Indicadores são leituras auxiliares para decisão; não substituem conferência contábil, fiscal ou legal.
        </p>
      </div>

      <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Painel do negócio</p>
          <h2 className="text-lg font-bold text-slate-900">
            {tenantLabel ? tenantLabel : "Sua empresa"}
            <span className="ml-2 text-xs font-normal text-slate-400 print:hidden">(só vocês veem estes números)</span>
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refresh()}
            disabled={loading}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "A atualizar…" : "Atualizar"}
          </button>
          <Link
            href="/fluxo-real-ia"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:border-brand-200 hover:bg-brand-50"
            title="Copiloto com os números deste painel — caixa realizado e IA"
          >
            Caixa + IA
          </Link>
          <Link
            href="/agentes"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:border-brand-200 hover:bg-brand-50"
            title="Criar tarefa e enviar ao Paperclip"
          >
            Integrações
          </Link>
          <Link
            href="/fluxo-projetado-ia"
            className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            Projeção + IA
          </Link>
          {projection ? (
            <button
              type="button"
              onClick={() => triggerPrintLiquiditySummary()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
              title="Abre a impressão do navegador. Escolha “Guardar como PDF” para levar o resumo a uma reunião."
            >
              Imprimir / PDF
            </button>
          ) : null}
        </div>
      </div>

      <AgentIntegrationsHomeCard apiBase={apiBase} tenantId={tenantId} token={token} refreshTick={refreshTick} />

      {error ? <p className="mt-3 text-sm text-rose-700 print:hidden">{error}</p> : null}

      {!projection && !loading && !error ? (
        <p className="mt-4 text-sm text-slate-500 print:hidden">Sem dados de projeção ainda.</p>
      ) : null}

      {projection ? (
        <>
          <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-stretch">
            <div className="flex flex-1 flex-wrap justify-center gap-2 sm:justify-between sm:gap-3">
              <PipelineStage
                href="#caixa"
                title="1 · Caixa"
                accentClass={netTone}
                big={formatBrlCompact(net)}
                small="Saldo do livro (entradas − saídas)"
              />
              <PipelineStage
                href="#ar-ap"
                title="2 · A receber"
                accentClass="text-sky-700"
                big={String(projection.open_receivables_count)}
                small={`Total aberto ${formatBrlCompact(projection.open_receivables_total)}`}
              />
              <PipelineStage
                href="#ar-ap"
                title="3 · A pagar"
                accentClass="text-orange-700"
                big={String(projection.open_payables_count)}
                small={`Total aberto ${formatBrlCompact(projection.open_payables_total)}`}
              />
              <PipelineStage
                href="#projecao"
                title="4 · 30 dias"
                accentClass={ind >= 0 ? "text-emerald-700" : "text-rose-700"}
                big={formatBrlCompact(projection.indicative_net_with_horizon)}
                small="Leitura indicativa no horizonte"
              />
            </div>

            <div className="flex w-full flex-col justify-center rounded-2xl border border-slate-100 bg-white px-4 py-4 shadow-inner print:break-inside-avoid lg:max-w-[220px]">
              <p className={`text-center text-sm font-bold ${h.tone}`}>{h.label}</p>
              <div className="mx-auto mt-3 h-2 w-full max-w-[160px] overflow-hidden rounded-full bg-slate-100 print:hidden">
                <div
                  className={`h-full rounded-full transition-all ${h.bar}`}
                  style={{
                    width: health === "calm" ? "78%" : health === "watch" ? "52%" : "28%",
                  }}
                />
              </div>
              <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-500">
                Indicativo combina caixa + o que vence no período. Não substitui conferência humana.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <KpiChip
              value={String(projection.cashbook_transactions_count)}
              label="Lançamentos"
              hint="No livro de caixa"
              tone="slate"
              tooltip="Quantidade de movimentos já registados no livro de caixa (entradas e saídas). Não é o mesmo que títulos em aberto."
            />
            <KpiChip
              value={formatBrlCompact(projection.cashbook_inflow_total)}
              label="Entradas (total)"
              tone="emerald"
              tooltip="Soma de tudo que já entrou no caixa no período considerado pelo servidor — dinheiro que efetivamente passou pelo livro."
            />
            <KpiChip
              value={formatBrlCompact(projection.cashbook_outflow_total)}
              label="Saídas (total)"
              tone="rose"
              tooltip="Soma de tudo que já saiu do caixa no período considerado. Ajuda a ver o ritmo de despesas em relação às entradas."
            />
            <KpiChip
              value={formatBrlCompact(projection.receivables_due_within_horizon)}
              label="A receber no período"
              tone="brand"
              tooltip="Valor dos títulos a receber com vencimento dentro do horizonte da projeção (ex.: 30 dias). Ainda não entrou no caixa — é expectativa."
            />
            <KpiChip
              value={formatBrlCompact(projection.payables_due_within_horizon)}
              label="A pagar no período"
              tone="brand"
              tooltip="Valor dos títulos a pagar que vencem no horizonte. Serve para antecipar saídas; confira sempre com fornecedores e calendário real."
            />
            <KpiChip
              value={`${projection.horizon_days}d`}
              label="Horizonte"
              hint="Projeção atual"
              tone="slate"
              tooltip="Número de dias à frente usados nesta leitura (projeção). Pode alterar-se no painel de projeção abaixo, se o servidor permitir."
            />
          </div>

          <div className="mt-5 rounded-xl border border-slate-200/90 bg-white/90 px-3 py-3 shadow-sm sm:px-4">
            <div className="flex flex-col gap-2 print:hidden sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Comparar com cenário salvo
                </p>
                <InfoTip
                  label="Comparar com cenário salvo"
                  text="Um cenário é uma ‘foto’ dos números guardada na secção Projeção. Serve para ver se a situação melhorou ou piorou em relação a um dia em que decidiram guardar. Não substitui análise contábil."
                />
              </div>
              <Link href="#projecao" className="text-[11px] font-semibold text-brand-700 hover:underline">
                Guardar novo cenário ↓
              </Link>
            </div>
            <p className="mt-1 hidden text-[11px] font-bold uppercase tracking-wide text-slate-600 print:block">
              Comparar com cenário salvo
            </p>
            {savedForecasts.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-500 print:hidden">
                Ainda não há cenários guardados. Na secção <strong>4 · Projeção</strong> abaixo, use o botão para gravar
                um snapshot — depois ele aparece aqui para comparar com o dia de hoje.
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-3 print:hidden sm:flex-row sm:items-end sm:gap-4">
                <div className="min-w-0 flex-1">
                  <label htmlFor="compare-forecast" className="sr-only">
                    Escolher cenário salvo para comparar
                  </label>
                  <NativeSelect
                    id="compare-forecast"
                    value={compareForecastId}
                    onChange={(e) => setCompareForecastId(e.target.value)}
                    disabled={loading}
                    className="max-w-md text-xs"
                  >
                    <option value="">Não comparar — só visão atual</option>
                    {savedForecasts.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.title} ({f.horizon_days}d ·{" "}
                        {new Date(f.created_at).toLocaleDateString("pt-BR", { dateStyle: "short" })})
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                {compareLoading ? (
                  <p className="text-xs text-slate-500">A carregar cenário…</p>
                ) : null}
              </div>
            )}
            {compareForecastId && compareDetail ? (
              <p className="mt-2 hidden text-xs text-slate-700 print:block">
                <span className="font-semibold">Cenário na comparação:</span> {compareDetail.title}
              </p>
            ) : null}
            {compareForecastId && !compareLoading && !compareDetail ? (
              <p className="mt-3 text-xs text-rose-700 print:hidden">
                Não foi possível carregar este cenário. Talvez tenha sido apagado — escolha outro ou guarde um novo na
                projeção.
              </p>
            ) : null}
            {compareForecastId && compareDetail && !compareLoading ? (
              <div className="mt-4 rounded-lg border border-brand-100 bg-brand-50/40 px-3 py-3 text-sm">
                <p className="font-semibold text-slate-800">
                  {compareDetail.title}
                  {snapAsOfLabel ? (
                    <span className="ml-1 text-xs font-normal text-slate-500">· foto em {snapAsOfLabel}</span>
                  ) : (
                    <span className="ml-1 text-xs font-normal text-slate-500">
                      · guardado em{" "}
                      {new Date(compareDetail.created_at).toLocaleDateString("pt-BR", { dateStyle: "short" })}
                    </span>
                  )}
                </p>
                {horizonMismatch ? <p className="mt-1 text-xs text-amber-800">{horizonMismatch}</p> : null}
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-md bg-white/80 px-2 py-2 shadow-sm">
                    <dt className="text-slate-500">Indicativo ({projection.horizon_days} dias) — agora</dt>
                    <dd className="font-bold tabular-nums text-slate-900">{formatBrlCompact(ind)}</dd>
                  </div>
                  <div className="rounded-md bg-white/60 px-2 py-2 shadow-sm">
                    <dt className="text-slate-500">Indicativo no cenário</dt>
                    <dd className="font-bold tabular-nums text-slate-700">
                      {savedIndicative !== null ? formatBrlCompact(savedIndicative) : "—"}
                    </dd>
                  </div>
                  <div className="rounded-md bg-white/80 px-2 py-2 shadow-sm sm:col-span-2">
                    <dt className="text-slate-500">Variação do indicativo (agora − cenário)</dt>
                    <dd
                      className={`text-base font-bold tabular-nums ${
                        deltaInd === null
                          ? "text-slate-600"
                          : deltaInd > 0
                            ? "text-emerald-700"
                            : deltaInd < 0
                              ? "text-rose-700"
                              : "text-slate-700"
                      }`}
                    >
                      {deltaInd !== null ? formatSignedDeltaBrl(deltaInd) : "—"}
                    </dd>
                    <dd className="mt-1 text-[11px] leading-snug text-slate-500">
                      Positivo costuma significar leitura melhor que na foto; negativo, pior. Confira sempre os títulos e
                      o caixa em detalhe.
                    </dd>
                  </div>
                  {savedNet !== null ? (
                    <div className="rounded-md bg-white/60 px-2 py-2 shadow-sm sm:col-span-2">
                      <dt className="text-slate-500">Saldo do caixa — variação (agora − cenário)</dt>
                      <dd
                        className={`font-bold tabular-nums ${
                          deltaNet === null
                            ? "text-slate-600"
                            : deltaNet > 0
                              ? "text-emerald-700"
                              : deltaNet < 0
                                ? "text-rose-700"
                                : "text-slate-700"
                        }`}
                      >
                        {deltaNet !== null ? formatSignedDeltaBrl(deltaNet) : "—"}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {loading && !projection ? (
        <div className="mt-6 flex justify-center print:hidden">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        </div>
      ) : null}
    </section>
  );
}

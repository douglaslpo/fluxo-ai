"use client";

import { useCallback, useState } from "react";

import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/ui/empty-state";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import {
  createCashForecast,
  deleteCashForecast,
  listCashForecasts,
  type CashForecastSummary,
} from "../../lib/domain/forecasts";
import { getCashProjection, type CashProjection } from "../../lib/domain/cash-projection";

export type CashProjectionPanelProps = {
  apiBase: string;
  tenantId: string;
  token: string;
  onNotify: (message: string) => void;
};

/**
 * Fase C — projeção agregada + persistência de cenários (`cash_forecasts`, migração 004).
 */
export function CashProjectionPanel({ apiBase, tenantId, token, onNotify }: CashProjectionPanelProps) {
  const [horizon, setHorizon] = useState(30);
  const [scenarioTitle, setScenarioTitle] = useState("Cenário atual");
  const [data, setData] = useState<CashProjection | null>(null);
  const [saved, setSaved] = useState<CashForecastSummary[]>([]);

  const refreshSaved = useCallback(async () => {
    if (!tenantId || !token) return;
    const r = await listCashForecasts(apiBase, tenantId, token, 15);
    if (r.ok) setSaved(r.data);
  }, [apiBase, tenantId, token]);

  async function handleLoad() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await getCashProjection(apiBase, tenantId, token, horizon);
    if (!result.ok) {
      if (result.status === 503) {
        onNotify("Projeção indisponível: aplique a migração 003 (AR/AP) no Postgres.");
      } else {
        onNotify("Falha ao carregar projeção de caixa.");
      }
      return;
    }
    setData(result.data);
    onNotify("Projeção carregada.");
  }

  async function handleSaveScenario() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const title = scenarioTitle.trim() || `Cenário ${new Date().toISOString().slice(0, 10)}`;
    const result = await createCashForecast(apiBase, tenantId, token, {
      title,
      horizon_days: horizon,
      notes: null,
    });
    if (!result.ok) {
      if (result.status === 503) {
        onNotify("Cenários: aplique migrações 003 e 004 no Postgres.");
      } else {
        onNotify("Falha ao salvar cenário.");
      }
      return;
    }
    onNotify(`Cenário salvo: ${result.data.id}`);
    await refreshSaved();
  }

  async function handleListSaved() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const r = await listCashForecasts(apiBase, tenantId, token, 20);
    if (!r.ok) {
      if (r.status === 503) {
        onNotify("Tabela cash_forecasts ausente — migração 004.");
      } else {
        onNotify("Falha ao listar cenários.");
      }
      return;
    }
    setSaved(r.data);
    onNotify(`${r.data.length} cenário(s) salvos.`);
  }

  async function handleDeleteScenario(id: string) {
    if (!tenantId) return;
    const r = await deleteCashForecast(apiBase, tenantId, token, id);
    if (!r.ok) {
      onNotify("Falha ao excluir cenário.");
      return;
    }
    onNotify("Cenário removido.");
    await refreshSaved();
  }

  return (
    <div className="space-y-8">
      <p className="text-sm leading-relaxed text-slate-600">
        Indicativo: saldo histórico do caixa + títulos a receber a vencer no horizonte − a pagar a vencer. Migração{" "}
        <strong className="text-slate-800">003</strong> obrigatória para AR/AP; migração <strong className="text-slate-800">004</strong>{" "}
        para salvar cenários.
      </p>

      <div className="flex flex-wrap items-end gap-4">
        <Field label="Horizonte (dias)" htmlFor="horizon-days" className="w-auto min-w-[140px]">
          <Input
            id="horizon-days"
            type="number"
            min={1}
            max={366}
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value) || 30)}
            className="max-w-[100px]"
          />
        </Field>
        <Button type="button" onClick={handleLoad} disabled={!token || !tenantId}>
          Carregar projeção
        </Button>
      </div>

      {data ? (
        <ul className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/50 p-4 text-sm text-slate-700">
          <li>
            <strong className="text-slate-900">Caixa (histórico):</strong> entradas R$ {data.cashbook_inflow_total} / saídas R${" "}
            {data.cashbook_outflow_total} → líquido R$ {data.cashbook_net_balance} ({data.cashbook_transactions_count} lanç.)
          </li>
          <li>
            <strong className="text-slate-900">AR abertos:</strong> R$ {data.open_receivables_total} ({data.open_receivables_count}{" "}
            títulos)
          </li>
          <li>
            <strong className="text-slate-900">AP abertos:</strong> R$ {data.open_payables_total} ({data.open_payables_count} títulos)
          </li>
          <li>
            <strong className="text-slate-900">AR a vencer em {data.horizon_days}d:</strong> R$ {data.receivables_due_within_horizon}
          </li>
          <li>
            <strong className="text-slate-900">AP a vencer em {data.horizon_days}d:</strong> R$ {data.payables_due_within_horizon}
          </li>
          <li>
            <strong className="text-slate-900">Indicativo no horizonte:</strong>{" "}
            <span className="font-semibold text-brand-800">R$ {data.indicative_net_with_horizon}</span>
          </li>
          <li className="text-xs text-slate-500">Referência: {data.as_of}</li>
        </ul>
      ) : (
        <EmptyState title="Nenhum dado de projeção carregado" description="Defina o horizonte e clique em “Carregar projeção”." />
      )}

      <div className="space-y-4 border-t border-slate-100 pt-8">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Cenários persistidos</h3>
        <p className="text-xs text-slate-500">
          Grava o resultado de <code className="rounded bg-slate-100 px-1 font-mono">compute_cash_projection</code> no servidor.
        </p>
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Título do cenário" htmlFor="scenario-title" className="min-w-[200px] flex-1">
            <Input
              id="scenario-title"
              value={scenarioTitle}
              onChange={(e) => setScenarioTitle(e.target.value)}
              placeholder="Ex.: Baseline março"
            />
          </Field>
          <Button type="button" onClick={handleSaveScenario} disabled={!token || !tenantId}>
            Salvar snapshot
          </Button>
          <Button type="button" variant="outline" onClick={handleListSaved} disabled={!token || !tenantId}>
            Listar cenários
          </Button>
        </div>
        {saved.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum cenário na lista — salve ou liste após migração 004.</p>
        ) : (
          <ul className="space-y-2">
            {saved.map((f) => (
              <li
                key={f.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <span className="text-slate-700">
                  {f.title} — {f.horizon_days}d — {f.created_at.slice(0, 10)}
                </span>
                <Button type="button" size="sm" variant="danger" onClick={() => handleDeleteScenario(f.id)}>
                  Excluir
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

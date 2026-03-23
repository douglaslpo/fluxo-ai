"use client";

import { useCallback, useEffect, useState } from "react";

import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/ui/empty-state";
import { buildRealisticPadariaCashDemo } from "../../lib/demo/padaria-realistic-dataset";
import {
  createCashTransaction,
  describeCashMovementType,
  getFinancialSummary,
  labelCashMovementType,
  listCashTransactions,
  type CashTransaction,
  type FinancialSummary,
} from "../../lib/domain/cashflow";

export type CashflowPanelProps = {
  apiBase: string;
  tenantId: string;
  token: string;
  onNotify: (message: string) => void;
};

function txTone(t: string): "success" | "danger" | "neutral" {
  if (t === "inflow") return "success";
  if (t === "outflow") return "danger";
  return "neutral";
}

/**
 * UI do livro de caixa (M2): lançamento exemplo, listagem e resumo.
 */
export function CashflowPanel({ apiBase, tenantId, token, onNotify }: CashflowPanelProps) {
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [populating, setPopulating] = useState(false);

  const refreshListAndSummary = useCallback(
    async (silent: boolean) => {
      if (!tenantId || !token) return;
      const [listRes, sumRes] = await Promise.all([
        listCashTransactions(apiBase, tenantId, token),
        getFinancialSummary(apiBase, tenantId, token),
      ]);
      if (listRes.ok) setTransactions(listRes.data);
      else if (!silent) onNotify("Falha ao listar transações.");
      if (sumRes.ok) setSummary(sumRes.data);
      else if (!silent) onNotify("Falha ao carregar resumo financeiro.");
    },
    [apiBase, tenantId, token, onNotify],
  );

  useEffect(() => {
    if (!tenantId || !token) {
      setTransactions([]);
      setSummary(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const [listRes, sumRes] = await Promise.all([
        listCashTransactions(apiBase, tenantId, token),
        getFinancialSummary(apiBase, tenantId, token),
      ]);
      if (cancelled) return;
      if (listRes.ok) setTransactions(listRes.data);
      if (sumRes.ok) setSummary(sumRes.data);
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase, tenantId, token]);

  async function handleAddSampleTransaction() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await createCashTransaction(apiBase, tenantId, token, {
      type: "inflow",
      amount: 287.45,
      category: "vendas",
      occurred_at: new Date().toISOString(),
      description: "PIX avulso - cliente balcao (cafe + salgados)",
    });
    if (!result.ok) {
      onNotify("Falha ao criar transação.");
      return;
    }
    onNotify("Transação criada.");
    await refreshListAndSummary(false);
  }

  async function handlePopulateDemoCashflow() {
    if (!tenantId || !token) {
      onNotify("Crie um tenant antes.");
      return;
    }
    setPopulating(true);
    try {
      const rows = buildRealisticPadariaCashDemo();
      for (const row of rows) {
        const result = await createCashTransaction(apiBase, tenantId, token, row);
        if (!result.ok) {
          onNotify("Falha ao criar lançamentos demo (ver permissões e API).");
          return;
        }
      }
      await refreshListAndSummary(false);
      onNotify(`${rows.length} lançamentos realistas (entradas e saídas) criados — resumo atualizado.`);
    } finally {
      setPopulating(false);
    }
  }

  async function handleListTransactions() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await listCashTransactions(apiBase, tenantId, token);
    if (!result.ok) {
      onNotify("Falha ao listar transações.");
      return;
    }
    setTransactions(result.data);
    onNotify(`Transações carregadas: ${result.data.length}`);
  }

  async function handleLoadSummary() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await getFinancialSummary(apiBase, tenantId, token);
    if (!result.ok) {
      onNotify("Falha ao carregar resumo financeiro.");
      return;
    }
    setSummary(result.data);
    onNotify("Resumo financeiro carregado.");
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={handlePopulateDemoCashflow}
          disabled={!token || !tenantId || populating}
        >
          {populating ? "A criar…" : "Popular caixa (dados realistas)"}
        </Button>
        <Button type="button" variant="secondary" onClick={handleAddSampleTransaction} disabled={!token || !tenantId}>
          + Uma entrada exemplo
        </Button>
        <Button type="button" variant="secondary" onClick={handleListTransactions} disabled={!token || !tenantId}>
          Atualizar lista
        </Button>
        <Button type="button" variant="outline" onClick={handleLoadSummary} disabled={!token || !tenantId}>
          Atualizar resumo
        </Button>
      </div>
      <p className="text-xs text-slate-500">
        Com empresa selecionada, a lista e o resumo carregam automaticamente. O botão realista cria ~22 lançamentos (POS, PIX, boletos, folha, fornecedores).
      </p>

      <div>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Transações</h3>
        {transactions.length === 0 ? (
          <EmptyState
            title="Nenhuma transação listada"
            description="Confirme a empresa no topo. Se a caixa estiver vazia, use Popular caixa (dados realistas)."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Tipo</th>
                  <th className="px-3 py-2.5">Categoria</th>
                  <th className="px-3 py-2.5 text-right">Valor (R$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="bg-white hover:bg-slate-50/80">
                    <td className="px-3 py-2.5">
                      <Badge
                        tone={txTone(tx.type)}
                        title={describeCashMovementType(tx.type)}
                        aria-label={describeCashMovementType(tx.type)}
                      >
                        {labelCashMovementType(tx.type)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{tx.category}</td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">{tx.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Resumo financeiro</h3>
        {summary ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Entradas", value: `R$ ${summary.inflow_total}`, tone: "text-emerald-800" as const },
              { label: "Saídas", value: `R$ ${summary.outflow_total}`, tone: "text-red-800" as const },
              { label: "Saldo líquido", value: `R$ ${summary.net_balance}`, tone: "text-slate-900" as const },
              { label: "Qtd. transações", value: String(summary.transactions_count), tone: "text-slate-700" as const },
            ].map((row) => (
              <div
                key={row.label}
                className="rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 shadow-sm"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{row.label}</p>
                <p className={`mt-1 text-lg font-semibold tabular-nums ${row.tone}`}>{row.value}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Resumo ainda não carregado"
            description="Com tenant e sessão válidos o resumo carrega automaticamente, ou use Atualizar resumo."
          />
        )}
      </div>
    </div>
  );
}

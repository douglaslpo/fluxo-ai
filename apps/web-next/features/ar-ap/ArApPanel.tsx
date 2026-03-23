"use client";

import { useEffect, useState } from "react";

import {
  REALISTIC_DEMO_PAYABLES,
  REALISTIC_DEMO_RECEIVABLES,
} from "../../lib/demo/padaria-realistic-dataset";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/ui/empty-state";
import {
  createPayable,
  describePayableStatus,
  labelPayableStatus,
  listPayables,
  patchPayable,
  type Payable,
} from "../../lib/domain/payables";
import {
  createReceivable,
  describeReceivableStatus,
  labelReceivableStatus,
  listReceivables,
  patchReceivable,
  type Receivable,
} from "../../lib/domain/receivables";

export type ArApPanelProps = {
  apiBase: string;
  tenantId: string;
  token: string;
  onNotify: (message: string) => void;
};

function dueInDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

function statusTone(s: string): "success" | "warning" | "danger" | "neutral" {
  if (s === "open") return "warning";
  if (s === "settled" || s === "paid") return "success";
  if (s === "cancelled") return "danger";
  return "neutral";
}

/**
 * M3/M4 — títulos a receber e a pagar (Fase B). Liquidação com vínculo ao caixa via PATCH + `cash_transaction_id`.
 */
export function ArApPanel({ apiBase, tenantId, token, onNotify }: ArApPanelProps) {
  const [receivables, setReceivables] = useState<Receivable[]>([]);
  const [payables, setPayables] = useState<Payable[]>([]);
  const [populatingTitulos, setPopulatingTitulos] = useState(false);

  useEffect(() => {
    if (!tenantId || !token) {
      setReceivables([]);
      setPayables([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const [ar, ap] = await Promise.all([
        listReceivables(apiBase, tenantId, token, { limit: 80 }),
        listPayables(apiBase, tenantId, token, { limit: 80 }),
      ]);
      if (cancelled) return;
      if (ar.ok) setReceivables(ar.data);
      if (ap.ok) setPayables(ap.data);
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase, tenantId, token]);

  async function handlePopulateDemoTitulos() {
    if (!tenantId || !token) {
      onNotify("Crie um tenant antes.");
      return;
    }
    setPopulatingTitulos(true);
    try {
      for (const row of REALISTIC_DEMO_RECEIVABLES) {
        const result = await createReceivable(apiBase, tenantId, token, {
          counterparty_name: row.counterparty_name,
          description: row.description,
          amount: row.amount,
          due_at: dueInDays(row.due_in_days),
        });
        if (!result.ok) {
          onNotify("Falha ao criar títulos a receber demo.");
          return;
        }
      }
      for (const row of REALISTIC_DEMO_PAYABLES) {
        const result = await createPayable(apiBase, tenantId, token, {
          vendor_name: row.vendor_name,
          description: row.description,
          amount: row.amount,
          due_at: dueInDays(row.due_in_days),
        });
        if (!result.ok) {
          onNotify("Falha ao criar títulos a pagar demo.");
          return;
        }
      }
      const [ar, ap] = await Promise.all([
        listReceivables(apiBase, tenantId, token, { limit: 80 }),
        listPayables(apiBase, tenantId, token, { limit: 80 }),
      ]);
      if (ar.ok) setReceivables(ar.data);
      if (ap.ok) setPayables(ap.data);
      onNotify(
        `Títulos demo criados: ${REALISTIC_DEMO_RECEIVABLES.length} a receber + ${REALISTIC_DEMO_PAYABLES.length} a pagar.`,
      );
    } finally {
      setPopulatingTitulos(false);
    }
  }

  async function handleCreateSampleReceivable() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await createReceivable(apiBase, tenantId, token, {
      counterparty_name: "Mercadinho Dois Irmaos ME",
      description: "NF 5512 - Paes e doces atacado - venc. fatura 10 dias",
      amount: 742.8,
      due_at: dueInDays(10),
    });
    if (!result.ok) {
      onNotify("Falha ao criar título a receber (aplique a migração 003 no Postgres?).");
      return;
    }
    onNotify("Título a receber criado.");
    const listed = await listReceivables(apiBase, tenantId, token, { limit: 80 });
    if (listed.ok) setReceivables(listed.data);
  }

  async function handleListReceivables() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await listReceivables(apiBase, tenantId, token, { limit: 50 });
    if (!result.ok) {
      onNotify("Falha ao listar títulos a receber.");
      return;
    }
    setReceivables(result.data);
    onNotify(`Contas a receber: ${result.data.length} título(s).`);
  }

  async function handleCancelFirstOpenReceivable() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const listed = await listReceivables(apiBase, tenantId, token, { status: "open", limit: 1 });
    if (!listed.ok || listed.data.length === 0) {
      onNotify("Nenhum título a receber aberto.");
      return;
    }
    const id = listed.data[0].id;
    const patched = await patchReceivable(apiBase, tenantId, token, id, { status: "cancelled" });
    if (!patched.ok) {
      onNotify("Falha ao cancelar título a receber.");
      return;
    }
    onNotify(`Título a receber cancelado (${id.slice(0, 8)}…).`);
    await handleListReceivables();
  }

  async function handleCreateSamplePayable() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await createPayable(apiBase, tenantId, token, {
      vendor_name: "Ovos & Cia Distribuidora LTDA",
      description: "NF 2288 - Ovos brancos grau A (30 bandejas) - boleto",
      amount: 516.45,
      due_at: dueInDays(12),
    });
    if (!result.ok) {
      onNotify("Falha ao criar título a pagar (aplique a migração 003 no Postgres?).");
      return;
    }
    onNotify("Título a pagar criado.");
    const listed = await listPayables(apiBase, tenantId, token, { limit: 80 });
    if (listed.ok) setPayables(listed.data);
  }

  async function handleListPayables() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await listPayables(apiBase, tenantId, token, { limit: 50 });
    if (!result.ok) {
      onNotify("Falha ao listar título a pagar.");
      return;
    }
    setPayables(result.data);
    onNotify(`Contas a pagar: ${result.data.length} título(s).`);
  }

  async function handleCancelFirstOpenPayable() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const listed = await listPayables(apiBase, tenantId, token, { status: "open", limit: 1 });
    if (!listed.ok || listed.data.length === 0) {
      onNotify("Nenhum título a pagar aberto.");
      return;
    }
    const id = listed.data[0].id;
    const patched = await patchPayable(apiBase, tenantId, token, id, { status: "cancelled" });
    if (!patched.ok) {
      onNotify("Falha ao cancelar título a pagar.");
      return;
    }
    onNotify(`Título a pagar cancelado (${id.slice(0, 8)}…).`);
    await handleListPayables();
  }

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Contas a receber</h3>
        <p className="text-xs text-slate-500">Títulos de clientes — valores a receber. A liquidação pode vincular uma entrada no caixa.</p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={handlePopulateDemoTitulos}
            disabled={!token || !tenantId || populatingTitulos}
          >
            {populatingTitulos ? "A criar…" : "Popular títulos (demo realista)"}
          </Button>
          <Button type="button" variant="secondary" onClick={handleCreateSampleReceivable} disabled={!token || !tenantId}>
            + Um título a receber
          </Button>
          <Button type="button" variant="secondary" onClick={handleListReceivables} disabled={!token || !tenantId}>
            Atualizar lista
          </Button>
          <Button type="button" variant="outline" onClick={handleCancelFirstOpenReceivable} disabled={!token || !tenantId}>
            Cancelar 1º em aberto
          </Button>
        </div>
        {receivables.length === 0 ? (
          <EmptyState
            title="Nenhum título a receber"
            description="Os títulos carregam com a empresa selecionada. Se estiver vazio, use Popular títulos (demo realista)."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Situação</th>
                  <th className="px-3 py-2.5">Cliente</th>
                  <th className="px-3 py-2.5 text-right">Valor</th>
                  <th className="px-3 py-2.5">Vencimento</th>
                  <th className="px-3 py-2.5">Lançamento caixa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {receivables.map((r) => (
                  <tr key={r.id} className="bg-white hover:bg-slate-50/80">
                    <td className="px-3 py-2.5">
                      <Badge
                        tone={statusTone(r.status)}
                        title={describeReceivableStatus(r.status)}
                        aria-label={describeReceivableStatus(r.status)}
                      >
                        {labelReceivableStatus(r.status)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-800">{r.counterparty_name}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">R$ {r.amount}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-600">
                      {r.due_at.slice(0, 10)}
                    </td>
                    <td className="max-w-[140px] truncate px-3 py-2.5 font-mono text-xs text-slate-500">
                      {r.cash_transaction_id ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="space-y-4 border-t border-slate-100 pt-8">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">Contas a pagar</h3>
        <p className="text-xs text-slate-500">Títulos de fornecedores — valores a pagar. O pagamento pode vincular uma saída no caixa.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={handleCreateSamplePayable} disabled={!token || !tenantId}>
            + Um título a pagar
          </Button>
          <Button type="button" variant="secondary" onClick={handleListPayables} disabled={!token || !tenantId}>
            Atualizar lista
          </Button>
          <Button type="button" variant="outline" onClick={handleCancelFirstOpenPayable} disabled={!token || !tenantId}>
            Cancelar 1º em aberto
          </Button>
        </div>
        {payables.length === 0 ? (
          <EmptyState
            title="Nenhum título a pagar"
            description="O botão Popular títulos na secção acima cria também contas a pagar de exemplo."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Situação</th>
                  <th className="px-3 py-2.5">Fornecedor</th>
                  <th className="px-3 py-2.5 text-right">Valor</th>
                  <th className="px-3 py-2.5">Vencimento</th>
                  <th className="px-3 py-2.5">Lançamento caixa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payables.map((p) => (
                  <tr key={p.id} className="bg-white hover:bg-slate-50/80">
                    <td className="px-3 py-2.5">
                      <Badge
                        tone={statusTone(p.status)}
                        title={describePayableStatus(p.status)}
                        aria-label={describePayableStatus(p.status)}
                      >
                        {labelPayableStatus(p.status)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-800">{p.vendor_name}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">R$ {p.amount}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-600">
                      {p.due_at.slice(0, 10)}
                    </td>
                    <td className="max-w-[140px] truncate px-3 py-2.5 font-mono text-xs text-slate-500">
                      {p.cash_transaction_id ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

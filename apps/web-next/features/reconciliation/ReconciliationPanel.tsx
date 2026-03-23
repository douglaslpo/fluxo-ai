"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "../../components/ui/button";
import { CollapsibleSection } from "../../components/ui/collapsible-section";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { NativeSelect } from "../../components/ui/native-select";
import { Textarea } from "../../components/ui/textarea";
import { labelCashMovementType } from "../../lib/domain/cashflow";
import {
  createBankReconciliationLine,
  dismissBankReconciliationLine,
  getBankMatchCandidates,
  importBankReconciliationCsv,
  importBankReconciliationOfx,
  listBankReconciliationLines,
  listTenantWebhookDeliveryFailures,
  matchBankReconciliationLine,
  postBankReconciliationBatchMatch,
  postBankReconciliationComboMatch,
  type BankReconciliationLine,
  type CashMatchCandidate,
  type WebhookDeliveryFailure,
} from "../../lib/domain/reconciliation";

export type ReconciliationPanelProps = {
  apiBase: string;
  tenantId: string;
  token: string;
  onNotify: (message: string) => void;
};

function labelBankLineStatus(s: BankReconciliationLine["status"]): string {
  if (s === "pending") return "Pendente";
  if (s === "matched") return "Conciliado";
  return "Ignorado";
}

function serverUnavailableMessage(status: number, detail?: string): string {
  if (status === 503) {
    return "Conciliação bancária não está disponível neste ambiente. Peça ao administrador para ativar o módulo no servidor.";
  }
  return detail || "Não foi possível concluir. Tente de novo ou fale com o suporte.";
}

/**
 * Conciliação pensada para o utilizador final: importar extrato, escolher linha, encontrar no caixa e confirmar.
 * Opções técnicas (lote, webhook, UUID manual) ficam em "Avançado".
 */
export function ReconciliationPanel({ apiBase, tenantId, token, onNotify }: ReconciliationPanelProps) {
  const [lines, setLines] = useState<BankReconciliationLine[]>([]);
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [cashTxId, setCashTxId] = useState("");
  const [candidates, setCandidates] = useState<CashMatchCandidate[]>([]);
  const [dateWindowDays, setDateWindowDays] = useState(3);
  const [requireTextMatch, setRequireTextMatch] = useState(false);
  const [amountTolerance, setAmountTolerance] = useState(0);
  const [labelWordSimilarityMin, setLabelWordSimilarityMin] = useState(0);
  const [comboLineIds, setComboLineIds] = useState("");
  const [webhookFailures, setWebhookFailures] = useState<WebhookDeliveryFailure[]>([]);
  const [searching, setSearching] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const ofxInputRef = useRef<HTMLInputElement>(null);

  const selectedLine = useMemo(
    () => lines.find((l) => l.id === selectedLineId) ?? lines[0] ?? null,
    [lines, selectedLineId],
  );

  useEffect(() => {
    if (!tenantId || !token) {
      setLines([]);
      setSelectedLineId(null);
      setCandidates([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const r = await listBankReconciliationLines(apiBase, tenantId, token, { status: "pending" });
      if (cancelled || !r.ok) return;
      setLines(r.data);
      setCandidates([]);
      if (r.data[0]) {
        setSelectedLineId((prev) => (prev && r.data.some((x) => x.id === prev) ? prev : r.data[0].id));
      } else {
        setSelectedLineId(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase, tenantId, token]);

  async function refreshPending() {
    if (!tenantId) return;
    const r = await listBankReconciliationLines(apiBase, tenantId, token, { status: "pending" });
    if (!r.ok) {
      onNotify("Não foi possível carregar o extrato pendente.");
      return;
    }
    setLines(r.data);
    setCandidates([]);
    if (r.data[0]) {
      setSelectedLineId((prev) => (prev && r.data.some((x) => x.id === prev) ? prev : r.data[0].id));
    } else {
      setSelectedLineId(null);
    }
    onNotify(
      r.data.length === 0
        ? "Nenhuma linha pendente no extrato importado."
        : `${r.data.length} linha(s) do extrato aguardando conferência.`,
    );
  }

  async function handleCreateSampleCredit() {
    if (!tenantId) {
      onNotify("Selecione uma empresa no topo da página.");
      return;
    }
    const r = await createBankReconciliationLine(apiBase, tenantId, token, {
      label: "PIX recebido — demonstração (como no extrato)",
      amount: 1000,
      posted_at: new Date().toISOString(),
      external_id: "ext-demo-credit",
    });
    if (!r.ok) {
      onNotify(serverUnavailableMessage(r.status));
      return;
    }
    onNotify("Linha de exemplo adicionada. Procure no caixa uma entrada de R$ 1.000,00.");
    await refreshPending();
  }

  async function handleCreateSampleDebit() {
    if (!tenantId) {
      onNotify("Selecione uma empresa no topo da página.");
      return;
    }
    const r = await createBankReconciliationLine(apiBase, tenantId, token, {
      label: "Pagamento / débito — demonstração (extrato)",
      amount: -250.5,
      posted_at: new Date().toISOString(),
      external_id: "ext-demo-debit",
    });
    if (!r.ok) {
      onNotify(serverUnavailableMessage(r.status));
      return;
    }
    onNotify("Linha de exemplo adicionada. Procure no caixa uma saída de R$ 250,50.");
    await refreshPending();
  }

  async function handleImportCsv() {
    if (!tenantId) return;
    const f = csvInputRef.current?.files?.[0];
    if (!f) {
      onNotify("Escolha um ficheiro CSV exportado pelo banco (UTF-8).");
      return;
    }
    const r = await importBankReconciliationCsv(apiBase, tenantId, token, f);
    if (!r.ok) {
      onNotify(serverUnavailableMessage(r.status));
      return;
    }
    const { created, parse_errors: pe } = r.data;
    const extra = pe.length ? ` Algumas linhas do ficheiro tinham avisos (${pe.length}).` : "";
    onNotify(`Importámos ${created} movimento(s) do extrato.${extra}`);
    await refreshPending();
  }

  async function handleImportOfx() {
    if (!tenantId) return;
    const f = ofxInputRef.current?.files?.[0];
    if (!f) {
      onNotify("Escolha um ficheiro OFX ou QFX do seu banco.");
      return;
    }
    const r = await importBankReconciliationOfx(apiBase, tenantId, token, f);
    if (!r.ok) {
      onNotify(serverUnavailableMessage(r.status));
      return;
    }
    const { created, parse_errors: pe } = r.data;
    const extra = pe.length ? ` Alguns avisos no ficheiro (${pe.length}).` : "";
    onNotify(`Importámos ${created} movimento(s) do extrato.${extra}`);
    await refreshPending();
  }

  async function handleSearchCash() {
    if (!tenantId || !selectedLine) {
      onNotify("Selecione uma linha do extrato na tabela abaixo.");
      return;
    }
    setSearching(true);
    setCandidates([]);
    try {
      const r = await getBankMatchCandidates(apiBase, tenantId, token, selectedLine.id, {
        dateWindowDays,
        requireTextMatch,
        limit: 40,
        amountTolerance: amountTolerance > 0 ? amountTolerance : undefined,
        labelWordSimilarityMin: labelWordSimilarityMin > 0 ? labelWordSimilarityMin : undefined,
      });
      if (!r.ok) {
        onNotify(
          r.status === 503 && (r.message.includes("word_similarity") || r.message.includes("pg_trgm"))
            ? "Ajuste a pesquisa: em Avançado, desative «similaridade de texto» ou peça ao administrador para atualizar o servidor."
            : serverUnavailableMessage(r.status, r.message),
        );
        return;
      }
      setCandidates(r.data);
      if (r.data[0]) setCashTxId(r.data[0].id);
      else setCashTxId("");
      onNotify(
        r.data.length
          ? `Encontrámos ${r.data.length} movimento(s) no caixa com valor e tipo parecidos. Toque em «Usar este» e confirme.`
          : "Não encontrámos movimento no caixa com o mesmo valor. Registe primeiro em Caixa ou alargue a data em Avançado.",
      );
    } finally {
      setSearching(false);
    }
  }

  async function handleConfirmMatch() {
    if (!tenantId || !selectedLine || !cashTxId.trim()) {
      onNotify("Escolha um lançamento sugerido (botão «Usar este») antes de confirmar.");
      return;
    }
    const r = await matchBankReconciliationLine(apiBase, tenantId, token, selectedLine.id, cashTxId.trim(), {
      amountTolerance: amountTolerance > 0 ? amountTolerance : undefined,
    });
    if (!r.ok) {
      onNotify(
        "Não bateu: crédito no extrato precisa de entrada no caixa; débito precisa de saída, com o mesmo valor.",
      );
      return;
    }
    onNotify("Conciliação guardada — esta linha do extrato ficou ligada ao caixa.");
    setCandidates([]);
    setCashTxId("");
    await refreshPending();
  }

  async function handleDismissSelected() {
    if (!tenantId || !selectedLine) {
      onNotify("Selecione uma linha do extrato.");
      return;
    }
    const r = await dismissBankReconciliationLine(apiBase, tenantId, token, selectedLine.id);
    if (!r.ok) {
      onNotify("Não foi possível ignorar esta linha.");
      return;
    }
    onNotify("Linha marcada como ignorada (ex.: taxa que não entra no caixa).");
    setCandidates([]);
    setCashTxId("");
    await refreshPending();
  }

  async function handleComboCandidates() {
    if (!tenantId) return;
    const parts = comboLineIds
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length < 2) {
      onNotify("Em Avançado: indique pelo menos dois identificadores de linha, separados por vírgula.");
      return;
    }
    const r = await postBankReconciliationComboMatch(apiBase, tenantId, token, {
      line_ids: parts,
      date_window_days: dateWindowDays,
      amount_tolerance: amountTolerance > 0 ? amountTolerance : undefined,
      require_text_match: requireTextMatch,
      label_word_similarity_min: labelWordSimilarityMin > 0 ? labelWordSimilarityMin : undefined,
      limit: 40,
    });
    if (!r.ok) {
      onNotify(
        r.status === 503 && (r.message.includes("word_similarity") || r.message.includes("pg_trgm"))
          ? "Desative similaridade em Avançado ou atualize o servidor."
          : r.status === 409
            ? "Uma das linhas já não está pendente."
            : "Não foi possível calcular o conjunto.",
      );
      return;
    }
    setCandidates(r.data.candidates);
    if (r.data.candidates[0]) setCashTxId(r.data.candidates[0].id);
    onNotify(
      `Soma de ${r.data.line_count} linhas = R$ ${r.data.combined_amount}. Escolha o lançamento e use Confirmar (ou Conciliar lote em Avançado).`,
    );
  }

  async function handleBatchMatchComboLines() {
    if (!tenantId) return;
    const parts = comboLineIds
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length < 2 || !cashTxId.trim()) {
      onNotify("Preencha os IDs das linhas e o lançamento de caixa (Avançado).");
      return;
    }
    const r = await postBankReconciliationBatchMatch(apiBase, tenantId, token, {
      line_ids: parts,
      cash_transaction_id: cashTxId.trim(),
      amount_tolerance: amountTolerance > 0 ? amountTolerance : undefined,
    });
    if (!r.ok) {
      onNotify("Lote não gravado: confira valores e se todas as linhas estão pendentes.");
      return;
    }
    onNotify("Várias linhas conciliadas de uma vez.");
    setComboLineIds("");
    setCandidates([]);
    await refreshPending();
  }

  async function handleListWebhookFailures() {
    if (!tenantId) return;
    const r = await listTenantWebhookDeliveryFailures(apiBase, tenantId, token, { limit: 15 });
    if (!r.ok) {
      onNotify("Registo de integrações indisponível neste ambiente.");
      return;
    }
    setWebhookFailures(r.data);
    onNotify(`${r.data.length} evento(s) com falha de entrega (detalhe em Avançado).`);
  }

  function shortId(id: string): string {
    return `${id.slice(0, 8)}…${id.slice(-4)}`;
  }

  function candidateMovementLabel(t: string): string {
    if (t === "inflow" || t === "outflow") return labelCashMovementType(t);
    return t;
  }

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/80 p-5 shadow-sm">
        <p className="text-sm leading-relaxed text-slate-700">
          <strong className="text-slate-900">O que faz aqui:</strong> junta o <strong>extrato do banco</strong> ao que já
          registou em <strong className="text-slate-900">Caixa — entradas e saídas</strong>. Importe o ficheiro, escolha
          cada movimento pendente e ligue-o ao lançamento certo no livro de caixa.
        </p>
        <p className="mt-3 text-sm text-slate-600">
          <Link href="/#caixa" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
            Abrir secção Caixa
          </Link>{" "}
          para conferir ou criar movimentos antes de conciliar.
        </p>
      </div>

      <section className="space-y-3" aria-labelledby="recon-step-import">
        <h3 id="recon-step-import" className="text-sm font-bold text-slate-900">
          1. Trazer o extrato do banco
        </h3>
        <p className="text-xs text-slate-500">
          Muitos bancos permitem exportar <strong>OFX</strong> ou <strong>CSV</strong>. Use o ficheiro tal como sai do
          home banking.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="flex flex-wrap items-end gap-2">
            <Input ref={csvInputRef} type="file" accept=".csv,text/csv" disabled={!token || !tenantId} className="max-w-xs text-sm" />
            <Button type="button" variant="secondary" onClick={handleImportCsv} disabled={!token || !tenantId}>
              Importar CSV
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Input
              ref={ofxInputRef}
              type="file"
              accept=".ofx,.qfx,application/x-ofx,text/x-ofx"
              disabled={!token || !tenantId}
              className="max-w-xs text-sm"
            />
            <Button type="button" variant="secondary" onClick={handleImportOfx} disabled={!token || !tenantId}>
              Importar OFX
            </Button>
          </div>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="recon-step-demo">
        <h3 id="recon-step-demo" className="text-sm font-bold text-slate-900">
          Ou experimentar com linhas de exemplo
        </h3>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={handleCreateSampleCredit} disabled={!token || !tenantId}>
            Simular PIX recebido (R$ 1.000)
          </Button>
          <Button type="button" variant="outline" onClick={handleCreateSampleDebit} disabled={!token || !tenantId}>
            Simular pagamento no extrato (R$ 250,50)
          </Button>
          <Button type="button" onClick={refreshPending} disabled={!token || !tenantId}>
            Atualizar lista do extrato
          </Button>
        </div>
      </section>

      {selectedLine ? (
        <div className="rounded-lg border border-brand-200 bg-brand-50/40 px-4 py-3 text-sm text-slate-800">
          <p className="font-semibold text-brand-900">Linha selecionada no extrato</p>
          <p className="mt-1">
            <span className="tabular-nums font-medium text-slate-900">R$ {selectedLine.amount}</span>
            <span className="text-slate-500"> · </span>
            {selectedLine.label}
            <span className="text-slate-500"> · </span>
            {selectedLine.posted_at.slice(0, 10)}
          </p>
        </div>
      ) : null}

      <section className="space-y-3" aria-labelledby="recon-step-match">
        <h3 id="recon-step-match" className="text-sm font-bold text-slate-900">
          2. Ligar ao caixa
        </h3>
        <p className="text-xs text-slate-500">
          Valor <strong>positivo</strong> no extrato = entrada de dinheiro no caixa. Valor <strong>negativo</strong> = saída
          (pagamento).
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={handleSearchCash}
            disabled={!token || !tenantId || !selectedLine || searching}
          >
            {searching ? "A procurar…" : "Procurar no caixa"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={handleConfirmMatch}
            disabled={!token || !tenantId || !cashTxId.trim() || !selectedLine}
          >
            Confirmar conciliação
          </Button>
          <Button type="button" variant="outline" onClick={handleDismissSelected} disabled={!token || !tenantId || !selectedLine}>
            Ignorar linha (não entra no caixa)
          </Button>
        </div>
        {cashTxId ? (
          <p className="text-xs text-slate-600">
            Lançamento escolhido: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">{shortId(cashTxId)}</code>
          </p>
        ) : null}
      </section>

      {candidates.length > 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-sm font-semibold text-emerald-950">Sugestões no livro de caixa</p>
          <p className="mt-1 text-xs text-emerald-900/90">Toque em «Usar este» e depois em Confirmar conciliação.</p>
          <ul className="mt-3 space-y-3">
            {candidates.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-2 rounded-lg border border-emerald-100 bg-white/90 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm text-slate-800">
                  <span className="font-medium text-slate-900">{candidateMovementLabel(c.type)}</span>
                  <span className="text-slate-500"> · </span>
                  <span className="tabular-nums">R$ {c.amount}</span>
                  <span className="text-slate-500"> · </span>
                  {c.category}
                  <span className="text-slate-500"> · </span>
                  {c.occurred_at.slice(0, 10)}
                </div>
                <Button type="button" size="sm" variant={cashTxId === c.id ? "secondary" : "outline"} onClick={() => setCashTxId(c.id)}>
                  Usar este
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {lines.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 text-center text-sm text-slate-600">
          Ainda não há linhas pendentes. Importe um extrato ou use os botões de exemplo acima.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Situação</th>
                <th className="px-3 py-2.5 text-right">Valor</th>
                <th className="px-3 py-2.5">Descrição no extrato</th>
                <th className="px-3 py-2.5">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((l) => {
                const active = selectedLine?.id === l.id;
                return (
                  <tr
                    key={l.id}
                    className={`cursor-pointer bg-white transition hover:bg-slate-50/80 ${active ? "bg-brand-50/60 ring-1 ring-inset ring-brand-200" : ""}`}
                    onClick={() => {
                      setSelectedLineId(l.id);
                      setCandidates([]);
                      setCashTxId("");
                    }}
                  >
                    <td className="px-3 py-2.5 font-medium text-slate-700">{labelBankLineStatus(l.status)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-900">R$ {l.amount}</td>
                    <td className="max-w-[280px] px-3 py-2.5 text-slate-700">
                      <span className="line-clamp-2">{l.label}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-500">{l.posted_at.slice(0, 10)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <CollapsibleSection
        title="Avançado — contador, TI ou várias linhas"
        subtitle="Lote, identificadores técnicos, tolerâncias e registos de integração."
        defaultOpen={false}
        className="border-amber-200/80 bg-amber-50/20"
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-800">Várias linhas do extrato → um lançamento</p>
            <Textarea
              value={comboLineIds}
              onChange={(e) => setComboLineIds(e.target.value)}
              placeholder="Identificadores internos das linhas (separados por vírgula) — uso técnico"
              rows={2}
              className="max-w-3xl text-xs"
              disabled={!token || !tenantId}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleComboCandidates} disabled={!token || !tenantId}>
                Pré-visualizar soma
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={handleBatchMatchComboLines} disabled={!token || !tenantId}>
                Conciliar lote (gravar)
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex flex-col gap-1 sm:flex-row sm:items-center">
              <span className="text-slate-600">Proximidade da data</span>
              <NativeSelect
                value={dateWindowDays}
                onChange={(e) => setDateWindowDays(Number(e.target.value))}
                disabled={!token || !tenantId}
                className="max-w-[200px]"
              >
                <option value={0}>Mesmo dia</option>
                <option value={1}>± 1 dia</option>
                <option value={3}>± 3 dias</option>
                <option value={7}>± 7 dias</option>
              </NativeSelect>
            </label>
            <label className="flex max-w-xl cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                checked={requireTextMatch}
                onChange={(e) => setRequireTextMatch(e.target.checked)}
                disabled={!token || !tenantId}
              />
              <span className="text-slate-700">Exigir palavra da descrição do extrato também na descrição do caixa</span>
            </label>
            <label className="flex flex-col gap-1 sm:flex-row sm:items-center">
              <span className="text-slate-600">Tolerância (R$)</span>
              <NativeSelect
                value={amountTolerance}
                onChange={(e) => setAmountTolerance(Number(e.target.value))}
                disabled={!token || !tenantId}
                className="max-w-[140px]"
              >
                <option value={0}>Exato</option>
                <option value={0.01}>± 0,01</option>
                <option value={0.05}>± 0,05</option>
                <option value={0.1}>± 0,10</option>
              </NativeSelect>
            </label>
            <label className="flex flex-col gap-1 sm:flex-row sm:items-center">
              <span className="text-slate-600">Similaridade do texto</span>
              <NativeSelect
                value={labelWordSimilarityMin}
                onChange={(e) => setLabelWordSimilarityMin(Number(e.target.value))}
                disabled={!token || !tenantId}
                className="max-w-[160px]"
              >
                <option value={0}>Desligada</option>
                <option value={0.15}>Baixa</option>
                <option value={0.3}>Média</option>
                <option value={0.5}>Alta</option>
              </NativeSelect>
            </label>
          </div>

          <Field
            label="Identificador técnico do lançamento de caixa (opcional)"
            htmlFor="cash-tx-id-adv"
            hint="Só se colar manualmente um ID copiado de outra ferramenta."
          >
            <Input
              id="cash-tx-id-adv"
              value={cashTxId}
              onChange={(e) => setCashTxId(e.target.value)}
              placeholder="opcional"
              className="max-w-2xl font-mono text-xs"
            />
          </Field>

          <div>
            <Button type="button" size="sm" variant="ghost" onClick={handleListWebhookFailures} disabled={!token || !tenantId}>
              Ver falhas de integração (webhook)
            </Button>
            {webhookFailures.length > 0 ? (
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-slate-600">
                {webhookFailures.map((w) => (
                  <li key={w.id}>
                    {w.created_at.slice(0, 19)} — {w.event_type} — {w.last_error.slice(0, 80)}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
}

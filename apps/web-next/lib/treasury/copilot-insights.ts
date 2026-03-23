/**
 * Leituras derivadas do caixa para o copiloto (sem LLM) — texto em PT-BR para o utilizador.
 */
import type { CashTransaction, FinancialSummary } from "../domain/cashflow/types";
import type { CashProjection } from "../domain/cash-projection/types";

function brl(s: string): string {
  const n = Number(s);
  if (Number.isNaN(n)) return s;
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseAmt(s: string): number {
  const n = Number(s);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * Agrega saídas por categoria (valor absoluto para ordenação).
 */
function topOutflowCategories(transactions: CashTransaction[], limit: number): { category: string; total: number }[] {
  const map = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "outflow") continue;
    const cat = (t.category || "Sem categoria").trim() || "Sem categoria";
    map.set(cat, (map.get(cat) ?? 0) + parseAmt(t.amount));
  }
  return [...map.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

function maxMovement(
  transactions: CashTransaction[],
  type: "inflow" | "outflow",
): { amount: number; description: string; category: string } | null {
  let best: CashTransaction | null = null;
  let bestAmt = 0;
  for (const t of transactions) {
    if (t.type !== type) continue;
    const a = parseAmt(t.amount);
    if (a > bestAmt) {
      bestAmt = a;
      best = t;
    }
  }
  if (!best) return null;
  const desc = (best.description || "").trim() || "(sem descrição)";
  return {
    amount: bestAmt,
    description: desc.length > 56 ? `${desc.slice(0, 53)}…` : desc,
    category: best.category || "—",
  };
}

export type RealizedInsightLines = {
  /** Frases para mostrar ao utilizador */
  lines: string[];
  /** Mesmas linhas + metadados curtos para payload da tarefa (auditoria) */
  snapshot: string[];
};

/**
 * Gera insights a partir do resumo financeiro e dos lançamentos já carregados na API.
 */
export function buildRealizedCopilotInsights(
  summary: FinancialSummary,
  transactions: CashTransaction[],
): RealizedInsightLines {
  const lines: string[] = [];
  const net = parseAmt(summary.net_balance);
  const inf = parseAmt(summary.inflow_total);
  const out = parseAmt(summary.outflow_total);
  const n = summary.transactions_count;

  if (summary.from_date && summary.to_date) {
    lines.push(
      `Período do resumo: ${summary.from_date.slice(0, 10)} a ${summary.to_date.slice(0, 10)} (${n} lançamento${n === 1 ? "" : "s"}).`,
    );
  } else {
    lines.push(`Há ${n} lançamento${n === 1 ? "" : "s"} no livro de caixa considerado pelo servidor.`);
  }

  lines.push(`Entradas totais: ${brl(summary.inflow_total)} · Saídas totais: ${brl(summary.outflow_total)}.`);
  lines.push(`Saldo líquido do período: ${brl(summary.net_balance)}.`);

  if (n > 0 && out > inf * 1.05) {
    lines.push("As saídas superam as entradas neste recorte — vale conferir vencimentos e receitas pendentes.");
  } else if (n > 0 && net > 0 && inf > 0) {
    lines.push("Saldo líquido positivo neste recorte — bom ponto de partida para cruzar com políticas e metas.");
  }

  const tops = topOutflowCategories(transactions, 3);
  if (tops.length) {
    const parts = tops.map((x) => `${x.category} (${brl(String(x.total))})`);
    lines.push(`Principais categorias de saída: ${parts.join(", ")}.`);
  }

  const maxIn = maxMovement(transactions, "inflow");
  const maxOut = maxMovement(transactions, "outflow");
  if (maxIn) {
    lines.push(`Maior entrada: ${brl(String(maxIn.amount))} — ${maxIn.description} [${maxIn.category}].`);
  }
  if (maxOut) {
    lines.push(`Maior saída: ${brl(String(maxOut.amount))} — ${maxOut.description} [${maxOut.category}].`);
  }

  if (n === 0) {
    lines.push("Ainda não há movimentos no caixa — adicione lançamentos ou use dados de demonstração na página inicial.");
  }

  const snapshot = [
    `inflow_total=${summary.inflow_total}`,
    `outflow_total=${summary.outflow_total}`,
    `net_balance=${summary.net_balance}`,
    `transactions_count=${n}`,
    ...lines.slice(0, 8),
  ];

  return { lines, snapshot };
}

export function buildProjectedCopilotInsights(proj: CashProjection): RealizedInsightLines {
  const lines: string[] = [];
  lines.push(
    `Projeção com horizonte de ${proj.horizon_days} dias (referência ${proj.as_of.slice(0, 10)}).`,
  );
  lines.push(
    `Caixa (livro): entradas ${brl(proj.cashbook_inflow_total)}, saídas ${brl(proj.cashbook_outflow_total)}, líquido ${brl(proj.cashbook_net_balance)}.`,
  );
  lines.push(
    `Títulos em aberto: a receber ${brl(proj.open_receivables_total)} (${proj.open_receivables_count}) · a pagar ${brl(proj.open_payables_total)} (${proj.open_payables_count}).`,
  );
  lines.push(
    `No horizonte: vencimentos a receber ${brl(proj.receivables_due_within_horizon)} · a pagar ${brl(proj.payables_due_within_horizon)}.`,
  );
  lines.push(`Indicativo líquido (cenário atual): ${brl(proj.indicative_net_with_horizon)}.`);

  const snapshot = lines.map((l) => l.replace(/\s+/g, " ").trim());
  return { lines, snapshot };
}

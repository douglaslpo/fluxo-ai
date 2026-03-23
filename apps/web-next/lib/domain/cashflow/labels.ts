/**
 * Rótulos em PT-BR para tipos de movimento no livro de caixa.
 * Terminologia alinhada à prática contábil brasileira: entradas (recebimentos) e saídas (pagamentos).
 * @see literatura livro-caixa / Simples — entradas vs saídas de recursos
 */

export type CashMovementTypeApi = "inflow" | "outflow";

/** Texto curto para badges e tabelas. */
export function labelCashMovementType(type: CashMovementTypeApi): string {
  if (type === "inflow") return "Entrada";
  return "Saída";
}

/** Descrição para tooltip / aria (recebimento vs pagamento). */
export function describeCashMovementType(type: CashMovementTypeApi): string {
  if (type === "inflow") return "Entrada de caixa — recebimento de recursos";
  return "Saída de caixa — pagamento de despesas";
}

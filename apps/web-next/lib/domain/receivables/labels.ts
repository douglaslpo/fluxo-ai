/** Rótulos PT-BR para situação de títulos a receber (contas a receber). */

import type { Receivable } from "./types";

export function labelReceivableStatus(status: Receivable["status"]): string {
  switch (status) {
    case "open":
      return "Em aberto";
    case "settled":
      return "Liquidado";
    case "cancelled":
      return "Cancelado";
    default:
      return status;
  }
}

export function describeReceivableStatus(status: Receivable["status"]): string {
  switch (status) {
    case "open":
      return "Título em aberto — aguardando recebimento";
    case "settled":
      return "Título liquidado — valor recebido (pode estar vinculado ao caixa)";
    case "cancelled":
      return "Título cancelado — não será mais recebido";
    default:
      return status;
  }
}

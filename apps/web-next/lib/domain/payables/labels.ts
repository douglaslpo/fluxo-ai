/** Rótulos PT-BR para situação de títulos a pagar (contas a pagar). */

import type { Payable } from "./types";

export function labelPayableStatus(status: Payable["status"]): string {
  switch (status) {
    case "open":
      return "Em aberto";
    case "paid":
      return "Pago";
    case "cancelled":
      return "Cancelado";
    default:
      return status;
  }
}

export function describePayableStatus(status: Payable["status"]): string {
  switch (status) {
    case "open":
      return "Título em aberto — aguardando pagamento";
    case "paid":
      return "Título pago — despesa quitada (pode estar vinculado ao caixa)";
    case "cancelled":
      return "Título cancelado — não será mais pago";
    default:
      return status;
  }
}

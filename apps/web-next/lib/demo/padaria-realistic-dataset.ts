/**
 * Dados sintéticos com cara de operação real de padaria (BR): valores com centavos,
 * descrições no estilo extrato/POS/boleto, sem PII identificável.
 * Uso: botões "Popular demo" no web-next e referência para seeds SQL.
 */

import type { CashTransactionCreateInput } from "../domain/cashflow";

export function demoCashOccurredDaysAgo(daysAgo: number, hourUtc = 12, minuteUtc = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return d.toISOString();
}

/** Lançamentos de caixa — mistura de cartão, PIX, maquininha, folha e fornecedores. */
export function buildRealisticPadariaCashDemo(): CashTransactionCreateInput[] {
  const t = demoCashOccurredDaysAgo;
  return [
    {
      type: "inflow",
      amount: 2387.44,
      category: "vendas",
      occurred_at: t(0, 19, 12),
      description: "STONE *PADARIA - Vendas TEF debito/credito - liq. D+1",
    },
    {
      type: "inflow",
      amount: 412.73,
      category: "vendas",
      occurred_at: t(0, 14, 8),
      description: "PIX recebido - Ref. encomenda doces (QR loja)",
    },
    {
      type: "outflow",
      amount: 1247.9,
      category: "insumos",
      occurred_at: t(0, 9, 40),
      description: "TED FORNECEDOR - Moinho Boa Vista Ltda - NF 88447",
    },
    {
      type: "inflow",
      amount: 1892.0,
      category: "vendas",
      occurred_at: t(1, 18, 55),
      description: "Fechamento caixa (dinheiro + PIX) - sabado",
    },
    {
      type: "outflow",
      amount: 387.62,
      category: "servicos",
      occurred_at: t(1, 8, 5),
      description: "DEB AUTOMATICO - CELESC - energia ref. competencia",
    },
    {
      type: "inflow",
      amount: 156.4,
      category: "vendas",
      occurred_at: t(2, 11, 33),
      description: "PIX *Maria A. - salgados festa infantil (sinal)",
    },
    {
      type: "outflow",
      amount: 2156.78,
      category: "folha",
      occurred_at: t(2, 7, 0),
      description: "FOLHA PAGAMENTO - credito em conta colaboradores",
    },
    {
      type: "inflow",
      amount: 967.15,
      category: "vendas",
      occurred_at: t(3, 16, 22),
      description: "CIELO *VDA - parcela unica - NS 908821",
    },
    {
      type: "outflow",
      amount: 89.9,
      category: "impostos",
      occurred_at: t(3, 10, 0),
      description: "DARF GPS - Simples Nacional (DAS)",
    },
    {
      type: "inflow",
      amount: 523.0,
      category: "outros",
      occurred_at: t(4, 15, 0),
      description: "Aluguel de vitrine - doceria parceira (espaco sabado)",
    },
    {
      type: "outflow",
      amount: 642.35,
      category: "insumos",
      occurred_at: t(4, 8, 50),
      description: "BOLETO PAGO - Laticinios Vale Verde - NF 22109",
    },
    {
      type: "inflow",
      amount: 1744.88,
      category: "vendas",
      occurred_at: t(5, 19, 5),
      description: "REDE *MAQUININHA - liquidacao vendas loja",
    },
    {
      type: "outflow",
      amount: 1850.0,
      category: "aluguel",
      occurred_at: t(5, 6, 30),
      description: "BOLETO ALUGUEL - Imobiliaria Centro Oeste - loja 12B",
    },
    {
      type: "inflow",
      amount: 328.67,
      category: "vendas",
      occurred_at: t(6, 12, 44),
      description: "PIX recebido - kit cafe escritorio (nota simplificada)",
    },
    {
      type: "outflow",
      amount: 127.4,
      category: "marketing",
      occurred_at: t(6, 9, 15),
      description: "Meta Ads - impulsionamento Instagram (7 dias)",
    },
    {
      type: "outflow",
      amount: 450.0,
      category: "servicos",
      occurred_at: t(7, 14, 0),
      description: "Honorarios contabeis - ref. competencia (boleto)",
    },
    {
      type: "inflow",
      amount: 2103.22,
      category: "vendas",
      occurred_at: t(8, 17, 38),
      description: "Venda cartao debito/cred - Stone - lote diario",
    },
    {
      type: "outflow",
      amount: 312.18,
      category: "insumos",
      occurred_at: t(8, 7, 20),
      description: "NF 99102 - Sacolas kraft + formas aluminio - Embalagens Sul",
    },
    {
      type: "inflow",
      amount: 778.05,
      category: "vendas",
      occurred_at: t(10, 13, 7),
      description: "PIX - pedido WhatsApp - torta salgada 25 fatias",
    },
    {
      type: "outflow",
      amount: 98.0,
      category: "servicos",
      occurred_at: t(10, 6, 0),
      description: "Internet fibra - fatura online (debito em conta)",
    },
    {
      type: "outflow",
      amount: 890.0,
      category: "manutencao",
      occurred_at: t(12, 11, 30),
      description: "NF servico - manutencao exaustor cozinha - Refrig. Silva",
    },
    {
      type: "inflow",
      amount: 1455.33,
      category: "vendas",
      occurred_at: t(14, 18, 0),
      description: "Fechamento POS domingo - feriado prolongado",
    },
  ];
}

export type DemoReceivableSeed = {
  counterparty_name: string;
  description: string;
  amount: number;
  due_in_days: number;
};

export type DemoPayableSeed = {
  vendor_name: string;
  description: string;
  amount: number;
  due_in_days: number;
};

/** Titulos a receber — clientes B2B, escola, pessoa fisica (ficticios). */
export const REALISTIC_DEMO_RECEIVABLES: DemoReceivableSeed[] = [
  {
    counterparty_name: "Restaurante Sabor Caseiro LTDA",
    description: "NF 7781 - Fornecimento paes e salgados marco/2025 - 2a parcela",
    amount: 3840.55,
    due_in_days: 8,
  },
  {
    counterparty_name: "Escola Municipal Vila Esperanca",
    description: "Contrato lanches escolares - fatura 04/2025 (refeicao)",
    amount: 6120.0,
    due_in_days: 18,
  },
  {
    counterparty_name: "Ana Paula Ferreira (PF)",
    description: "Bolo casamento - saldo apos sinal (doceria sob encomenda)",
    amount: 890.0,
    due_in_days: 3,
  },
  {
    counterparty_name: "Padaria e Conveniencia Bom Dia ME",
    description: "NF 992 - Atacado pao frances congelado - lote semanal",
    amount: 2247.33,
    due_in_days: 11,
  },
  {
    counterparty_name: "Igreja Nossa Senhora do Rosario",
    description: "Evento cafe comunitario - nota de prestacao servico",
    amount: 1180.0,
    due_in_days: 6,
  },
];

/** Titulos a pagar — fornecedores, impostos, servicos (ficticios). */
export const REALISTIC_DEMO_PAYABLES: DemoPayableSeed[] = [
  {
    vendor_name: "COPASA / Agua e Esgoto",
    description: "Fatura agua loja - competencia atual - cod. cliente 8844221",
    amount: 187.44,
    due_in_days: 5,
  },
  {
    vendor_name: "Distribuidora Trigo de Ouro LTDA",
    description: "NF 44012 - Farinha tipo 1 (40 sacos) + margarina industrial",
    amount: 3298.7,
    due_in_days: 9,
  },
  {
    vendor_name: "Prefeitura - ISS retido NF servico",
    description: "Guia ISS - prestacao servico evento corporativo",
    amount: 214.5,
    due_in_days: 4,
  },
  {
    vendor_name: "Gasbras Distribuidora LTDA",
    description: "GLP cozinha industrial - entrega botijao 45kg - NF 771",
    amount: 456.0,
    due_in_days: 7,
  },
  {
    vendor_name: "Contabilidade Horizonte Ltda",
    description: "Honorarios mensais - abertura obrigacoes Simples + folha",
    amount: 980.0,
    due_in_days: 14,
  },
];

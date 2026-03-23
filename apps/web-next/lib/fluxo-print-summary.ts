/**
 * Ativa o layout de impressão só do painel `#painel-liquidez` (ver `app/globals.css`).
 * No navegador: destino “Guardar como PDF” para levar o resumo a reuniões.
 */
export function triggerPrintLiquiditySummary(): void {
  if (typeof document === "undefined") return;
  document.body.classList.add("fluxo-print-summary");
  const done = () => {
    document.body.classList.remove("fluxo-print-summary");
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  requestAnimationFrame(() => {
    window.print();
  });
}

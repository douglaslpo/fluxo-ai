import type { PluginWidgetProps } from "@paperclipai/plugin-sdk/ui";

/**
 * Widget mínimo: configurar Bearer + usar tenantId das tools (payload.fluxoAi.tenantId no wakeup).
 */
export function FluxoTreasuryReadDashboardWidget({ context }: PluginWidgetProps) {
  return (
    <section aria-label="Fluxo tesouraria leitura">
      <strong>Fluxo AI — Tesouraria (leitura)</strong>
      <p style={{ fontSize: 13, margin: "8px 0 0" }}>
        Instância: <code>fluxoApiBase</code> + <code>bearerToken</code> (JWT Fluxo). Em cada tool, passe{" "}
        <code>tenantId</code> — no wakeup da API Fluxo use <code>payload.fluxoAi.tenantId</code>.
      </p>
      <p style={{ fontSize: 12, margin: "8px 0 0", opacity: 0.9 }}>
        Agente alvo: <code>treasury-ai-copilot</code> · task types <code>cashflow_realized_ai_review</code> /{" "}
        <code>cashflow_projected_ai_review</code>. Combine com o plugin <strong>Fluxo AI Bridge</strong> para{" "}
        <code>report-run-to-fluxo</code>.
      </p>
      <p style={{ fontSize: 12, opacity: 0.85 }}>Company: {context.companyId}</p>
    </section>
  );
}

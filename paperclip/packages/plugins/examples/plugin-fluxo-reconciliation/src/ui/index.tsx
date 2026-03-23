import type { PluginWidgetProps } from "@paperclipai/plugin-sdk/ui";

/**
 * Widget mínimo: lembrete de configurar Bearer + tenantId nas tools.
 */
export function FluxoReconciliationDashboardWidget({ context }: PluginWidgetProps) {
  return (
    <section aria-label="Fluxo conciliação">
      <strong>Fluxo AI — Conciliação</strong>
      <p style={{ fontSize: 13, margin: "8px 0 0" }}>
        Configure na instância: <code>fluxoApiBase</code> e <code>bearerToken</code> (JWT Fluxo). Passe{" "}
        <code>tenantId</code> em cada tool — use <code>payload.fluxoAi.tenantId</code> quando vier do wakeup.
      </p>
      <p style={{ fontSize: 12, opacity: 0.85 }}>Company: {context.companyId}</p>
    </section>
  );
}

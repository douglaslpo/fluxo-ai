import type { PluginWidgetProps } from "@paperclipai/plugin-sdk/ui";

/**
 * Widget mínimo: lembrete de configurar a instância e usar a tool `report-run-to-fluxo`.
 */
export function FluxoAiBridgeDashboardWidget({ context }: PluginWidgetProps) {
  return (
    <section aria-label="Fluxo AI Bridge">
      <strong>Fluxo AI Bridge</strong>
      <p style={{ marginTop: 8, fontSize: 14 }}>
        Configure <code>fluxoApiBase</code> e <code>callbackApiKey</code> nas configurações do plugin.
        A ferramenta do agente <code>report-run-to-fluxo</code> envia o resultado para a API Fluxo.
      </p>
      <div style={{ fontSize: 12, opacity: 0.85 }}>Company: {context.companyId}</div>
    </section>
  );
}

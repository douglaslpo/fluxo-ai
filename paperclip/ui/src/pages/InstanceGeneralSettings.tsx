import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { instanceSettingsApi } from "@/api/instanceSettings";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import {
  clearFluxoAdminBearer,
  readFluxoAdminBearer,
  readFluxoApiBase,
  writeFluxoAdminBearer,
  writeFluxoApiBase,
} from "../lib/fluxo-admin-local";
import { queryKeys } from "../lib/queryKeys";
import { cn } from "../lib/utils";

export function InstanceGeneralSettings() {
  const { t } = useTranslation();
  const { setBreadcrumbs } = useBreadcrumbs();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [fluxoApiBaseInput, setFluxoApiBaseInput] = useState(() => readFluxoApiBase());
  /** Valor em edição = token guardado ao abrir a página; é o mesmo enviado à API Fluxo (header Authorization). */
  const [fluxoTokenInput, setFluxoTokenInput] = useState(() => readFluxoAdminBearer() ?? "");
  const [fluxoLocalMsg, setFluxoLocalMsg] = useState<string | null>(null);
  const [fluxoTestPending, setFluxoTestPending] = useState(false);

  useEffect(() => {
    setBreadcrumbs([
      { label: "Instance Settings" },
      { label: "General" },
    ]);
  }, [setBreadcrumbs]);

  const generalQuery = useQuery({
    queryKey: queryKeys.instance.generalSettings,
    queryFn: () => instanceSettingsApi.getGeneral(),
  });

  const toggleMutation = useMutation({
    mutationFn: async (enabled: boolean) =>
      instanceSettingsApi.updateGeneral({ censorUsernameInLogs: enabled }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.instance.generalSettings });
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : "Failed to update general settings.");
    },
  });

  if (generalQuery.isLoading) {
    return <div className="text-sm text-muted-foreground">Loading general settings...</div>;
  }

  if (generalQuery.error) {
    return (
      <div className="text-sm text-destructive">
        {generalQuery.error instanceof Error
          ? generalQuery.error.message
          : "Failed to load general settings."}
      </div>
    );
  }

  const censorUsernameInLogs = generalQuery.data?.censorUsernameInLogs === true;

  function handleFluxoSave() {
    setFluxoLocalMsg(null);
    writeFluxoApiBase(fluxoApiBaseInput);
    const tok = fluxoTokenInput.trim();
    if (tok) writeFluxoAdminBearer(tok);
    else clearFluxoAdminBearer();
    setFluxoLocalMsg(t("instance.fluxoSaved"));
  }

  function handleFluxoClearToken() {
    setFluxoLocalMsg(null);
    clearFluxoAdminBearer();
    setFluxoTokenInput("");
    setFluxoLocalMsg(t("instance.fluxoCleared"));
  }

  const hasFluxoTokenInUi = Boolean(fluxoTokenInput.trim()) || Boolean(readFluxoAdminBearer());

  async function handleFluxoTest() {
    setFluxoLocalMsg(null);
    const base = fluxoApiBaseInput.trim().replace(/\/$/, "") || readFluxoApiBase();
    const bearer = fluxoTokenInput.trim() || readFluxoAdminBearer();
    if (!bearer) {
      setFluxoLocalMsg(t("instance.fluxoTestNoToken"));
      return;
    }
    setFluxoTestPending(true);
    try {
      const url = `${base}/v1/admin/tickets`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${bearer}`, Accept: "application/json" },
      });
      if (res.ok) {
        setFluxoLocalMsg(t("instance.fluxoTestOk", { status: String(res.status) }));
      } else {
        const text = await res.text().catch(() => "");
        setFluxoLocalMsg(
          t("instance.fluxoTestFail", {
            message: `HTTP ${res.status}${text ? ` — ${text.slice(0, 120)}` : ""}`,
          }),
        );
      }
    } catch (e) {
      setFluxoLocalMsg(
        t("instance.fluxoTestFail", { message: e instanceof Error ? e.message : String(e) }),
      );
    } finally {
      setFluxoTestPending(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-lg font-semibold">General</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Configure instance-wide defaults that affect how operator-visible logs are displayed.
        </p>
      </div>

      {actionError && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {actionError}
        </div>
      )}

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold">Censor username in logs</h2>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Hide the username segment in home-directory paths and similar operator-visible log output. Standalone
              username mentions outside of paths are not yet masked in the live transcript view. This is off by
              default.
            </p>
          </div>
          <button
            type="button"
            aria-label="Toggle username log censoring"
            disabled={toggleMutation.isPending}
            className={cn(
              "relative inline-flex h-5 w-9 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              censorUsernameInLogs ? "bg-green-600" : "bg-muted",
            )}
            onClick={() => toggleMutation.mutate(!censorUsernameInLogs)}
          >
            <span
              className={cn(
                "inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform",
                censorUsernameInLogs ? "translate-x-4.5" : "translate-x-0.5",
              )}
            />
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="space-y-1.5">
          <h2 className="text-sm font-semibold">{t("instance.fluxoSectionTitle")}</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("instance.fluxoSectionDesc")}</p>
        </div>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="fluxo-api-base">
              {t("instance.fluxoApiBaseLabel")}
            </label>
            <input
              id="fluxo-api-base"
              className="w-full max-w-xl rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              type="url"
              autoComplete="off"
              placeholder="http://127.0.0.1:8000"
              value={fluxoApiBaseInput}
              onChange={(e) => setFluxoApiBaseInput(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t("instance.fluxoApiBaseHint")}</p>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="fluxo-admin-bearer">
              {t("instance.fluxoAdminTokenLabel")}
            </label>
            <input
              id="fluxo-admin-bearer"
              className="w-full max-w-xl rounded-md border border-border bg-transparent px-2.5 py-1.5 font-mono text-[13px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ring"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder={t("instance.fluxoAdminTokenPlaceholder")}
              value={fluxoTokenInput}
              onChange={(e) => setFluxoTokenInput(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t("instance.fluxoAdminTokenHint")}</p>
          </div>
        </div>
        {fluxoLocalMsg ? (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            {fluxoLocalMsg}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90"
            onClick={handleFluxoSave}
          >
            {t("instance.fluxoSave")}
          </button>
          <button
            type="button"
            className="rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent"
            onClick={handleFluxoClearToken}
            disabled={!hasFluxoTokenInUi}
          >
            {t("instance.fluxoClearToken")}
          </button>
          <button
            type="button"
            className="rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent disabled:opacity-50"
            onClick={handleFluxoTest}
            disabled={fluxoTestPending}
          >
            {fluxoTestPending ? t("common.loading") : t("instance.fluxoTest")}
          </button>
        </div>
      </section>
    </div>
  );
}

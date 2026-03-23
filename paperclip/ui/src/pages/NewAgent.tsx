import { useState, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "@/lib/router";
import { useCompany } from "../context/CompanyContext";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { useToast } from "../context/ToastContext";
import { agentsApi } from "../api/agents";
import { companySkillsApi } from "../api/companySkills";
import { ApiError } from "../api/client";
import { queryKeys } from "../lib/queryKeys";
import { AGENT_ROLES } from "@paperclipai/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Shield, User, ChevronDown, Search } from "lucide-react";
import { cn, agentUrl } from "../lib/utils";
import { AgentConfigForm, type CreateConfigValues } from "../components/AgentConfigForm";
import { defaultCreateValues } from "../components/agent-config-defaults";
import { getUIAdapter } from "../adapters";
import { AgentIcon } from "../components/AgentIconPicker";
import {
  DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX,
  DEFAULT_CODEX_LOCAL_MODEL,
} from "@paperclipai/adapter-codex-local";
import { DEFAULT_CURSOR_LOCAL_MODEL } from "@paperclipai/adapter-cursor-local";
import { DEFAULT_GEMINI_LOCAL_MODEL } from "@paperclipai/adapter-gemini-local";

const SUPPORTED_ADVANCED_ADAPTER_TYPES = new Set<CreateConfigValues["adapterType"]>([
  "claude_local",
  "codex_local",
  "gemini_local",
  "opencode_local",
  "pi_local",
  "cursor",
  "openclaw_gateway",
]);

function formatHireError(
  error: unknown,
  translate: (key: string, options?: Record<string, unknown>) => string,
): string {
  if (error instanceof ApiError) {
    const body = error.body as {
      error?: string;
      details?: Array<{ path?: Array<string | number>; message?: string }>;
    };
    if (body?.details && Array.isArray(body.details) && body.details.length > 0) {
      return body.details
        .map((d) => {
          const p = d.path?.filter((x) => typeof x === "string").join(".") ?? "field";
          return `${p}: ${d.message}`;
        })
        .join(" · ");
    }
    return body?.error ?? error.message;
  }
  return error instanceof Error ? error.message : translate("newAgentPage.errors.generic");
}

function createValuesForAdapterType(adapterType: CreateConfigValues["adapterType"]): CreateConfigValues {
  const { adapterType: _discard, ...defaults } = defaultCreateValues;
  const nextValues: CreateConfigValues = { ...defaults, adapterType };
  if (adapterType === "codex_local") {
    nextValues.model = DEFAULT_CODEX_LOCAL_MODEL;
    nextValues.dangerouslyBypassSandbox = DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX;
  } else if (adapterType === "gemini_local") {
    nextValues.model = DEFAULT_GEMINI_LOCAL_MODEL;
  } else if (adapterType === "cursor") {
    nextValues.model = DEFAULT_CURSOR_LOCAL_MODEL;
  } else if (adapterType === "opencode_local") {
    nextValues.model = "";
  }
  return nextValues;
}

export function NewAgent() {
  const { t } = useTranslation();
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const presetAdapterType = searchParams.get("adapterType");

  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [role, setRole] = useState("general");
  const [reportsTo, setReportsTo] = useState("");
  const [configValues, setConfigValues] = useState<CreateConfigValues>(defaultCreateValues);
  const [selectedSkillKeys, setSelectedSkillKeys] = useState<string[]>([]);
  const [roleOpen, setRoleOpen] = useState(false);
  const [reportsToOpen, setReportsToOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [skillSearch, setSkillSearch] = useState("");
  const [skillImportSource, setSkillImportSource] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const expandedForPresetRef = useRef(false);

  const { data: agents } = useQuery({
    queryKey: queryKeys.agents.list(selectedCompanyId!),
    queryFn: () => agentsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  const {
    data: adapterModels,
    error: adapterModelsError,
    isLoading: adapterModelsLoading,
    isFetching: adapterModelsFetching,
  } = useQuery({
    queryKey: selectedCompanyId
      ? queryKeys.agents.adapterModels(selectedCompanyId, configValues.adapterType)
      : ["agents", "none", "adapter-models", configValues.adapterType],
    queryFn: () => agentsApi.adapterModels(selectedCompanyId!, configValues.adapterType),
    enabled: Boolean(selectedCompanyId),
  });

  const { data: companySkills } = useQuery({
    queryKey: queryKeys.companySkills.list(selectedCompanyId ?? ""),
    queryFn: () => companySkillsApi.list(selectedCompanyId!),
    enabled: Boolean(selectedCompanyId),
  });

  const isFirstAgent = !agents || agents.length === 0;
  const effectiveRole = isFirstAgent ? "ceo" : role;

  useEffect(() => {
    setBreadcrumbs([
      { label: t("newAgentPage.breadcrumbAgents"), href: "/agents" },
      { label: t("newAgentPage.breadcrumbNew") },
    ]);
  }, [setBreadcrumbs, t]);

  useEffect(() => {
    if (isFirstAgent) {
      if (!name) setName("CEO");
      if (!title) setTitle("CEO");
    }
  }, [isFirstAgent]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const requested = presetAdapterType;
    if (!requested) return;
    if (!SUPPORTED_ADVANCED_ADAPTER_TYPES.has(requested as CreateConfigValues["adapterType"])) {
      return;
    }
    setConfigValues((prev) => {
      if (prev.adapterType === requested) return prev;
      return createValuesForAdapterType(requested as CreateConfigValues["adapterType"]);
    });
  }, [presetAdapterType]);

  useEffect(() => {
    if (expandedForPresetRef.current) return;
    if (
      presetAdapterType &&
      SUPPORTED_ADVANCED_ADAPTER_TYPES.has(presetAdapterType as CreateConfigValues["adapterType"])
    ) {
      setAdvancedOpen(true);
      expandedForPresetRef.current = true;
    }
  }, [presetAdapterType]);

  const createAgent = useMutation({
    mutationFn: (data: Record<string, unknown>) => agentsApi.hire(selectedCompanyId!, data),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(selectedCompanyId!) });
      queryClient.invalidateQueries({ queryKey: queryKeys.approvals.list(selectedCompanyId!) });
      navigate(agentUrl(result.agent));
    },
    onError: (error) => {
      setFormError(formatHireError(error, t));
    },
  });

  const importSkillMutation = useMutation({
    mutationFn: (source: string) => companySkillsApi.importFromSource(selectedCompanyId!, source),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companySkills.list(selectedCompanyId!) });
      const keys = result.imported.map((s) => s.key);
      setSelectedSkillKeys((prev) => [...new Set([...prev, ...keys])]);
      setSkillImportSource("");
      pushToast({
        title: t("newAgentPage.importSuccessTitle"),
        body: t("newAgentPage.importSuccessBody", { count: result.imported.length }),
        tone: "success",
      });
      if (result.warnings.length > 0) {
        pushToast({
          title: t("newAgentPage.importSuccessTitle"),
          body: result.warnings.slice(0, 3).join("\n"),
          tone: "warn",
        });
      }
    },
    onError: (error) => {
      const msg = error instanceof ApiError ? error.message : t("newAgentPage.errors.generic");
      pushToast({ title: t("newAgentPage.importFailedTitle"), body: msg, tone: "error" });
    },
  });

  function buildAdapterConfig() {
    const adapter = getUIAdapter(configValues.adapterType);
    return adapter.buildAdapterConfig(configValues);
  }

  function handleSubmit() {
    if (!selectedCompanyId || !name.trim()) return;
    setFormError(null);
    if (configValues.adapterType === "opencode_local") {
      const selectedModel = configValues.model.trim();
      if (!selectedModel) {
        setFormError(t("newAgentPage.errors.openCodeModelRequired"));
        return;
      }
      if (adapterModelsError) {
        setFormError(
          adapterModelsError instanceof Error
            ? adapterModelsError.message
            : t("newAgentPage.errors.openCodeModelsLoad"),
        );
        return;
      }
      if (adapterModelsLoading || adapterModelsFetching) {
        setFormError(t("newAgentPage.errors.openCodeModelsLoading"));
        return;
      }
      const discovered = adapterModels ?? [];
      if (!discovered.some((entry) => entry.id === selectedModel)) {
        setFormError(
          discovered.length === 0
            ? t("newAgentPage.errors.openCodeNoModels")
            : t("newAgentPage.errors.openCodeModelUnavailable", { model: selectedModel }),
        );
        return;
      }
    }
    createAgent.mutate({
      name: name.trim(),
      role: effectiveRole,
      ...(title.trim() ? { title: title.trim() } : {}),
      ...(reportsTo ? { reportsTo } : {}),
      ...(selectedSkillKeys.length > 0 ? { desiredSkills: selectedSkillKeys } : {}),
      adapterType: configValues.adapterType,
      adapterConfig: buildAdapterConfig(),
      runtimeConfig: {
        heartbeat: {
          enabled: configValues.heartbeatEnabled,
          intervalSec: configValues.intervalSec,
          wakeOnDemand: true,
          cooldownSec: 10,
          maxConcurrentRuns: 1,
        },
      },
      budgetMonthlyCents: 0,
    });
  }

  const currentReportsTo = (agents ?? []).find((a) => a.id === reportsTo);
  const availableSkills = (companySkills ?? []).filter((skill) => !skill.key.startsWith("paperclipai/paperclip/"));

  const filteredSkills = useMemo(() => {
    const q = skillSearch.trim().toLowerCase();
    if (!q) return availableSkills;
    return availableSkills.filter((skill) => {
      const hay = `${skill.name} ${skill.key} ${skill.description ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [availableSkills, skillSearch]);

  const adapterSummaryLabel = t(`newAgentPage.adapters.${configValues.adapterType}`, {
    defaultValue: configValues.adapterType,
  });

  function toggleSkill(key: string, checked: boolean) {
    setSelectedSkillKeys((prev) => {
      if (checked) {
        return prev.includes(key) ? prev : [...prev, key];
      }
      return prev.filter((value) => value !== key);
    });
  }

  function roleLabel(roleKey: string) {
    return t(`newAgentPage.roles.${roleKey}`, { defaultValue: roleKey });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-lg font-semibold">{t("newAgentPage.title")}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t("newAgentPage.subtitle")}</p>
      </div>

      <div className="border border-border rounded-lg overflow-hidden shadow-sm">
        <div className="px-4 pt-4 pb-2">
          <input
            className="w-full text-lg font-semibold bg-transparent outline-none placeholder:text-muted-foreground/50"
            placeholder={t("newAgentPage.namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div className="px-4 pb-2">
          <input
            className="w-full bg-transparent outline-none text-sm text-muted-foreground placeholder:text-muted-foreground/40"
            placeholder={t("newAgentPage.titlePlaceholder")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-1.5 px-4 py-2 border-t border-border flex-wrap">
          <Popover open={roleOpen} onOpenChange={setRoleOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent/50 transition-colors",
                  isFirstAgent && "opacity-60 cursor-not-allowed",
                )}
                disabled={isFirstAgent}
              >
                <Shield className="h-3 w-3 text-muted-foreground" />
                {roleLabel(effectiveRole)}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-40 p-1" align="start">
              {AGENT_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={cn(
                    "flex items-center gap-2 w-full px-2 py-1.5 text-xs rounded hover:bg-accent/50",
                    r === role && "bg-accent",
                  )}
                  onClick={() => {
                    setRole(r);
                    setRoleOpen(false);
                  }}
                >
                  {roleLabel(r)}
                </button>
              ))}
            </PopoverContent>
          </Popover>

          <Popover open={reportsToOpen} onOpenChange={setReportsToOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent/50 transition-colors",
                  isFirstAgent && "opacity-60 cursor-not-allowed",
                )}
                disabled={isFirstAgent}
              >
                {currentReportsTo ? (
                  <>
                    <AgentIcon icon={currentReportsTo.icon} className="h-3 w-3 text-muted-foreground" />
                    {t("newAgentPage.reportsToPrefix", { name: currentReportsTo.name })}
                  </>
                ) : (
                  <>
                    <User className="h-3 w-3 text-muted-foreground" />
                    {isFirstAgent ? t("newAgentPage.reportsToCeo") : t("newAgentPage.reportsToPick")}
                  </>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-52 p-1" align="start">
              <button
                type="button"
                className={cn(
                  "flex items-center gap-2 w-full px-2 py-1.5 text-xs rounded hover:bg-accent/50",
                  !reportsTo && "bg-accent",
                )}
                onClick={() => {
                  setReportsTo("");
                  setReportsToOpen(false);
                }}
              >
                {t("newAgentPage.noManager")}
              </button>
              {(agents ?? []).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={cn(
                    "flex items-center gap-2 w-full px-2 py-1.5 text-xs rounded hover:bg-accent/50 truncate",
                    a.id === reportsTo && "bg-accent",
                  )}
                  onClick={() => {
                    setReportsTo(a.id);
                    setReportsToOpen(false);
                  }}
                >
                  <AgentIcon icon={a.icon} className="shrink-0 h-3 w-3 text-muted-foreground" />
                  {a.name}
                  <span className="text-muted-foreground ml-auto">{roleLabel(a.role)}</span>
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>

        <div className="border-t border-border bg-muted/20">
          <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
            <CollapsibleTrigger className="flex w-full items-start gap-2 px-4 py-3 text-left hover:bg-accent/30 transition-colors">
              <ChevronDown
                className={cn(
                  "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                  advancedOpen && "rotate-180",
                )}
              />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-medium">{t("newAgentPage.advancedSection")}</span>
                {!advancedOpen ? (
                  <span className="text-xs text-muted-foreground">
                    {t("newAgentPage.advancedClosedHint", { adapter: adapterSummaryLabel })}
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">{t("newAgentPage.advancedIntro")}</span>
                )}
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="border-t border-border">
                <AgentConfigForm
                  mode="create"
                  values={configValues}
                  onChange={(patch) => setConfigValues((prev) => ({ ...prev, ...patch }))}
                  adapterModels={adapterModels}
                />
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>

        <div className="border-t border-border px-4 py-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium">{t("newAgentPage.companySkillsTitle")}</h2>
              <p className="mt-1 text-xs text-muted-foreground max-w-prose">{t("newAgentPage.companySkillsIntro")}</p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/skills">{t("newAgentPage.companySkillsLink")}</Link>
            </Button>
          </div>

          <div className="rounded-lg border border-border bg-background p-3 space-y-2">
            <p className="text-xs font-medium">{t("newAgentPage.importCardTitle")}</p>
            <p className="text-xs text-muted-foreground">{t("newAgentPage.importCardBody")}</p>
            <Textarea
              value={skillImportSource}
              onChange={(e) => setSkillImportSource(e.target.value)}
              placeholder={t("newAgentPage.importPlaceholder")}
              rows={3}
              className="font-mono text-xs min-h-[4.5rem]"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!skillImportSource.trim() || importSkillMutation.isPending || !selectedCompanyId}
              onClick={() => importSkillMutation.mutate(skillImportSource.trim())}
            >
              {importSkillMutation.isPending ? t("newAgentPage.importing") : t("newAgentPage.importButton")}
            </Button>
          </div>

          {availableSkills.length > 0 ? (
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={skillSearch}
                onChange={(e) => setSkillSearch(e.target.value)}
                placeholder={t("newAgentPage.skillSearchPlaceholder")}
                className="pl-8 h-9 text-sm"
              />
            </div>
          ) : null}

          {availableSkills.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("newAgentPage.noCompanySkills")}</p>
          ) : filteredSkills.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("newAgentPage.noSkillMatches")}</p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {filteredSkills.map((skill) => {
                const inputId = `skill-${skill.id}`;
                const checked = selectedSkillKeys.includes(skill.key);
                return (
                  <div key={skill.id} className="flex items-start gap-3">
                    <Checkbox
                      id={inputId}
                      checked={checked}
                      onCheckedChange={(next) => toggleSkill(skill.key, next === true)}
                    />
                    <label htmlFor={inputId} className="grid gap-1 leading-none cursor-pointer">
                      <span className="text-sm font-medium">{skill.name}</span>
                      <span className="text-xs text-muted-foreground font-mono">{skill.description ?? skill.key}</span>
                    </label>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-border px-4 py-3">
          {isFirstAgent ? (
            <p className="text-xs text-muted-foreground mb-2">{t("newAgentPage.ceoFooter")}</p>
          ) : null}
          {formError ? <p className="text-xs text-destructive mb-2 whitespace-pre-wrap">{formError}</p> : null}
          <div className="flex items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate("/agents")}>
              {t("newAgentPage.cancel")}
            </Button>
            <Button size="sm" disabled={!name.trim() || createAgent.isPending} onClick={handleSubmit}>
              {createAgent.isPending ? t("newAgentPage.creating") : t("newAgentPage.create")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

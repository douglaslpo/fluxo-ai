import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Trash2, RefreshCw } from "lucide-react";
import { secretsApi } from "@/api/secrets";
import { queryKeys } from "@/lib/queryKeys";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/agent-config-primitives";
import type { CompanySecret } from "@paperclipai/shared";

/** Suggested secret names aligned with common adapter env vars (Gemini, Cursor, OpenAI, Anthropic). */
const SECRET_PRESETS = [
  { name: "GEMINI_API_KEY", label: "GEMINI_API_KEY", hint: "Gemini CLI (`gemini`) — alternativa: GOOGLE_API_KEY" },
  { name: "GOOGLE_API_KEY", label: "GOOGLE_API_KEY", hint: "Google AI / Gemini (alguns SDKs)" },
  { name: "CURSOR_API_KEY", label: "CURSOR_API_KEY", hint: "Opcional (headless); uso normal: `agent login` na máquina" },
  { name: "OPENAI_API_KEY", label: "OPENAI_API_KEY", hint: "OpenAI / Codex local" },
  { name: "ANTHROPIC_API_KEY", label: "ANTHROPIC_API_KEY", hint: "Claude / Anthropic" },
] as const;

type PresetOrCustom = (typeof SECRET_PRESETS)[number]["name"] | "custom";

interface CompanySecretsSettingsProps {
  companyId: string;
}

export function CompanySecretsSettings({ companyId }: CompanySecretsSettingsProps) {
  const queryClient = useQueryClient();
  const { data: secrets = [], isLoading } = useQuery({
    queryKey: queryKeys.secrets.list(companyId),
    queryFn: () => secretsApi.list(companyId),
    enabled: Boolean(companyId),
  });

  const [preset, setPreset] = useState<PresetOrCustom>("GEMINI_API_KEY");
  const [customName, setCustomName] = useState("");
  const [newValue, setNewValue] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [rotateTargetId, setRotateTargetId] = useState<string | null>(null);
  const [rotateValue, setRotateValue] = useState("");
  const [rotateError, setRotateError] = useState<string | null>(null);

  const resolvedNewName = preset === "custom" ? customName.trim() : preset;

  const existingNames = useMemo(() => new Set(secrets.map((s) => s.name)), [secrets]);

  const createMutation = useMutation({
    mutationFn: () => {
      if (!resolvedNewName) throw new Error("Indique o nome do segredo.");
      if (!newValue.trim()) throw new Error("Cole o valor da API key.");
      return secretsApi.create(companyId, {
        name: resolvedNewName,
        value: newValue.trim(),
        description: newDescription.trim() || null,
      });
    },
    onSuccess: () => {
      setFormError(null);
      setNewValue("");
      setNewDescription("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.secrets.list(companyId) });
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : "Falha ao guardar.");
    },
  });

  const rotateMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) => secretsApi.rotate(id, { value }),
    onSuccess: () => {
      setRotateError(null);
      setRotateTargetId(null);
      setRotateValue("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.secrets.list(companyId) });
    },
    onError: (err: unknown) => {
      setRotateError(err instanceof Error ? err.message : "Falha ao atualizar.");
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => secretsApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.secrets.list(companyId) });
    },
  });

  const presetHint = useMemo(() => {
    if (preset === "custom") return null;
    return SECRET_PRESETS.find((p) => p.name === preset)?.hint ?? null;
  }, [preset]);

  return (
    <div className="space-y-4">
      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        API keys &amp; secrets
      </div>
      <div className="space-y-4 rounded-md border border-border px-4 py-4">
        <div className="flex items-start gap-2">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Segredos encriptados ao nível da empresa. Ao criar ou editar um agente, em{" "}
            <strong className="text-foreground">Environment variables</strong>, use a mesma chave (ex.:{" "}
            <code className="rounded bg-muted px-1 text-xs">GEMINI_API_KEY</code>) e escolha{" "}
            <strong className="text-foreground">Secret</strong> → selecione o segredo guardado aqui.
            O valor nunca é mostrado depois de guardado — apenas atualize ou apague.
          </p>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">A carregar segredos…</p>
        ) : secrets.length > 0 ? (
          <ul className="space-y-2 border-t border-border pt-3">
            {secrets.map((s: CompanySecret) => (
              <li
                key={s.id}
                className="flex flex-col gap-2 rounded-md border border-border/80 bg-muted/20 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="font-mono text-sm font-medium">{s.name}</div>
                  {s.description ? (
                    <div className="text-xs text-muted-foreground">{s.description}</div>
                  ) : null}
                  <div className="text-[11px] text-muted-foreground">
                    Versão {s.latestVersion} · {s.provider}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {rotateTargetId === s.id ? (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                      <input
                        type="password"
                        autoComplete="new-password"
                        placeholder="Novo valor"
                        value={rotateValue}
                        onChange={(e) => setRotateValue(e.target.value)}
                        className="min-w-[12rem] rounded-md border border-border bg-background px-2 py-1.5 font-mono text-sm outline-none"
                      />
                      <Button
                        size="sm"
                        disabled={rotateMutation.isPending || !rotateValue.trim()}
                        onClick={() => rotateMutation.mutate({ id: s.id, value: rotateValue.trim() })}
                      >
                        {rotateMutation.isPending ? "…" : "Guardar novo valor"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        type="button"
                        onClick={() => {
                          setRotateTargetId(null);
                          setRotateValue("");
                          setRotateError(null);
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => {
                          setRotateTargetId(s.id);
                          setRotateValue("");
                          setRotateError(null);
                        }}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        Atualizar valor
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        type="button"
                        disabled={removeMutation.isPending}
                        onClick={() => {
                          if (!window.confirm(`Remover o segredo "${s.name}"? Os agentes que o usam deixam de o resolver.`)) {
                            return;
                          }
                          removeMutation.mutate(s.id);
                        }}
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Remover
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Ainda não há segredos. Adicione uma API key abaixo.</p>
        )}

        {rotateError ? <p className="text-sm text-destructive">{rotateError}</p> : null}

        <div className="space-y-3 border-t border-border pt-4">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Adicionar segredo
          </div>
          <Field
            label="Tipo / nome"
            hint="O nome costuma coincidir com a variável de ambiente do adapter (ex.: GEMINI_API_KEY)."
          >
            <div className="space-y-2">
              <select
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm outline-none"
                value={preset}
                onChange={(e) => setPreset(e.target.value as PresetOrCustom)}
              >
                {SECRET_PRESETS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Personalizado…</option>
              </select>
              {presetHint ? <p className="text-xs text-muted-foreground">{presetHint}</p> : null}
              {preset === "custom" ? (
                <input
                  className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 font-mono text-sm outline-none"
                  placeholder="NOME_DA_VARIAVEL"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                />
              ) : null}
            </div>
          </Field>

          <Field
            label="Valor (API key)"
            hint="Cola a chave completa (encriptada no servidor). Alternativa: autenticação por CLI (gemini auth login, agent login, etc.)."
          >
            <input
              type="password"
              autoComplete="new-password"
              className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 font-mono text-sm outline-none"
              placeholder="sk-… ou AIza…"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
            />
          </Field>

          <Field label="Descrição (opcional)" hint="Nota interna para a equipa.">
            <input
              type="text"
              className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm outline-none"
              placeholder="Ex.: Projeto Gemini produção"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
            />
          </Field>

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

          {resolvedNewName && existingNames.has(resolvedNewName) ? (
            <p className="text-sm text-amber-600 dark:text-amber-400">
              Já existe um segredo com o nome <code className="font-mono">{resolvedNewName}</code>. Usa
              &quot;Atualizar valor&quot; na lista ou escolhe outro nome.
            </p>
          ) : null}

          <Button
            size="sm"
            disabled={
              createMutation.isPending ||
              !resolvedNewName ||
              !newValue.trim() ||
              existingNames.has(resolvedNewName)
            }
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending ? "A guardar…" : "Guardar segredo"}
          </Button>
        </div>
      </div>
    </div>
  );
}

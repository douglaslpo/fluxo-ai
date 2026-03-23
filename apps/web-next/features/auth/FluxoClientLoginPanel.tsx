"use client";

import { FormEvent, useState } from "react";

import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { normalizeApiBase, saveFluxoSession } from "../../lib/session";

type LoginResult = {
  access_token: string;
  user_id: string;
  expires_at: string;
};

export type FluxoClientLoginPanelProps = {
  apiBase: string;
  onApiBaseChange: (value: string) => void;
  onLoggedIn: (token: string) => void;
  onStatus?: (message: string) => void;
};

/**
 * Login com e-mail e senha — `POST /v1/auth/login`.
 */
export function FluxoClientLoginPanel({
  apiBase,
  onApiBaseChange,
  onLoggedIn,
  onStatus,
}: FluxoClientLoginPanelProps) {
  const [email, setEmail] = useState("admin@demo.com");
  const [password, setPassword] = useState("FluxoDemo!2025");
  const [loading, setLoading] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const base = normalizeApiBase(apiBase);
    setLoading(true);
    onStatus?.("A validar…");
    try {
      const response = await fetch(`${base}/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        const detail = typeof err?.detail === "string" ? err.detail : "Credenciais inválidas ou conta inativa.";
        onStatus?.(detail);
        return;
      }
      const data: LoginResult = await response.json();
      saveFluxoSession({ token: data.access_token, apiBase });
      onLoggedIn(data.access_token);
      onStatus?.("Sessão iniciada.");
    } catch {
      onStatus?.("Erro de rede — confirme se a API está acessível.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setShowAdvanced((v) => !v)}
        className="text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
      >
        {showAdvanced ? "Ocultar opções avançadas" : "Avançado: endereço do servidor (API)"}
      </button>
      {showAdvanced ? (
        <Field
          label="Endereço do servidor (API)"
          htmlFor="entrada-fluxo-api"
          hint="Em produção costuma estar definido pela sua organização. Em desenvolvimento: http://localhost:8000"
        >
          <Input
            id="entrada-fluxo-api"
            value={apiBase}
            onChange={(e) => {
              onApiBaseChange(e.target.value);
              saveFluxoSession({ apiBase: e.target.value });
            }}
            placeholder="http://localhost:8000"
            autoComplete="url"
          />
        </Field>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Entrar</h2>
        <p className="text-xs leading-relaxed text-slate-600">
          Utilize o e-mail aprovado pelo administrador da plataforma. Primeira vez? Crie um pedido em{" "}
          <strong className="text-slate-800">Criar conta</strong> (separado).
        </p>
        <Field label="E-mail" htmlFor="entrada-email">
          <Input
            id="entrada-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </Field>
        <Field label="Senha" htmlFor="entrada-senha">
          <Input
            id="entrada-senha"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </Field>
        <Button type="submit" disabled={loading}>
          {loading ? "A entrar…" : "Entrar"}
        </Button>
        <p className="text-[10px] leading-relaxed text-slate-500">
          Demo local (após migração 008): <code className="rounded bg-slate-100 px-1">admin@demo.com</code> /{" "}
          <code className="rounded bg-slate-100 px-1">FluxoDemo!2025</code>
        </p>
      </form>
    </div>
  );
}

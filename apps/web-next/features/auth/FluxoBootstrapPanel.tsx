"use client";

import { FormEvent, useState } from "react";

import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { normalizeApiBase, saveFluxoSession } from "../../lib/session";

type LoginResult = { access_token: string; user_id: string; expires_at: string };

/**
 * Primeiro utilizador da base vazia — `POST /v1/auth/bootstrap-platform` (admin global).
 */
export function FluxoBootstrapPanel({
  apiBase,
  onApiBaseChange,
  onDone,
  onStatus,
}: {
  apiBase: string;
  onApiBaseChange: (v: string) => void;
  onDone: (token: string) => void;
  onStatus?: (m: string) => void;
}) {
  const [email, setEmail] = useState("admin@demo.com");
  const [fullName, setFullName] = useState("Admin plataforma");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      onStatus?.("Senha com mínimo 8 caracteres.");
      return;
    }
    const base = normalizeApiBase(apiBase);
    setLoading(true);
    onStatus?.("A criar administrador…");
    try {
      const r = await fetch(`${base}/v1/auth/bootstrap-platform`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, full_name: fullName, password }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        onStatus?.(typeof j.detail === "string" ? j.detail : "Bootstrap não permitido (já existem utilizadores).");
        return;
      }
      const data: LoginResult = await r.json();
      saveFluxoSession({ token: data.access_token, apiBase });
      onDone(data.access_token);
      onStatus?.("Administrador global criado. Guarde estas credenciais com segurança.");
    } catch {
      onStatus?.("Erro de rede.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-4 text-sm">
      <p className="font-semibold text-amber-950">Primeira instalação (base vazia)</p>
      <p className="text-xs text-amber-900">
        Só funciona quando <strong>não existe nenhum utilizador</strong> na base. Cria o primeiro admin global.
      </p>
      <Field label="API" htmlFor="boot-api">
        <Input
          id="boot-api"
          value={apiBase}
          onChange={(e) => {
            onApiBaseChange(e.target.value);
            saveFluxoSession({ apiBase: e.target.value });
          }}
        />
      </Field>
      <Field label="E-mail" htmlFor="boot-email">
        <Input id="boot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </Field>
      <Field label="Nome" htmlFor="boot-name">
        <Input id="boot-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
      </Field>
      <Field label="Senha do admin" htmlFor="boot-pw">
        <Input
          id="boot-pw"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
        />
      </Field>
      <Button type="submit" disabled={loading} variant="secondary">
        {loading ? "…" : "Criar admin global"}
      </Button>
    </form>
  );
}

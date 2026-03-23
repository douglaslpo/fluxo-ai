"use client";

import { FormEvent, useState } from "react";

import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { normalizeApiBase } from "../../lib/session";

export type FluxoRegisterFormProps = {
  apiBase: string;
  onStatus?: (message: string) => void;
  onSuccess?: () => void;
};

type RegisterResponse = { status: string; message: string };

/**
 * Pedido de cadastro — `POST /v1/auth/register` (fila até o admin global aprovar).
 */
export function FluxoRegisterForm({ apiBase, onStatus, onSuccess }: FluxoRegisterFormProps) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      onStatus?.("A senha deve ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== password2) {
      onStatus?.("As senhas não coincidem.");
      return;
    }
    const base = normalizeApiBase(apiBase);
    setLoading(true);
    onStatus?.("A enviar pedido…");
    try {
      const response = await fetch(`${base}/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, full_name: fullName, password }),
      });
      const data = (await response.json().catch(() => ({}))) as RegisterResponse & { detail?: string };
      if (!response.ok) {
        onStatus?.(typeof data.detail === "string" ? data.detail : "Não foi possível registar o pedido.");
        return;
      }
      onStatus?.(data.message || "Pedido enviado. Aguarde a aprovação do administrador.");
      onSuccess?.();
      setPassword("");
      setPassword2("");
    } catch {
      onStatus?.("Erro de rede.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Criar conta (aprovação)</h2>
      <p className="text-xs leading-relaxed text-slate-600">
        Os seus dados ficam pendentes até um <strong className="text-slate-800">administrador global</strong> aprovar em
        admin-web. Depois poderá entrar com e-mail e senha aqui.
      </p>
      <Field label="E-mail" htmlFor="reg-email">
        <Input
          id="reg-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
      </Field>
      <Field label="Nome completo" htmlFor="reg-nome">
        <Input
          id="reg-nome"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          autoComplete="name"
          required
          minLength={2}
        />
      </Field>
      <Field label="Senha" htmlFor="reg-senha" hint="Mínimo 8 caracteres.">
        <Input
          id="reg-senha"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          required
          minLength={8}
        />
      </Field>
      <Field label="Confirmar senha" htmlFor="reg-senha2">
        <Input
          id="reg-senha2"
          type="password"
          value={password2}
          onChange={(e) => setPassword2(e.target.value)}
          autoComplete="new-password"
          required
        />
      </Field>
      <Button type="submit" disabled={loading} variant="secondary">
        {loading ? "A enviar…" : "Enviar pedido de cadastro"}
      </Button>
    </form>
  );
}

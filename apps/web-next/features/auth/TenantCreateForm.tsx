"use client";

import { FormEvent, useMemo, useState } from "react";

import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { slugifyCompanyName } from "../../lib/slugify";

export type Tenant = {
  id: string;
  slug: string;
  name: string;
  created_at: string;
};

export type TenantCreateFormProps = {
  apiBase: string;
  token: string;
  onCreated: (tenant: Tenant) => void;
  onStatus?: (message: string) => void;
};

/**
 * Cria empresa (tenant) e associa o utilizador atual como owner — `POST /v1/tenants`.
 */
export function TenantCreateForm({ apiBase, token, onCreated, onStatus }: TenantCreateFormProps) {
  const [tenantName, setTenantName] = useState("");
  const [loading, setLoading] = useState(false);
  const generatedSlug = useMemo(() => slugifyCompanyName(tenantName), [tenantName]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const slug = slugifyCompanyName(tenantName);
    if (!slug) {
      onStatus?.("Indique o nome da empresa.");
      return;
    }
    setLoading(true);
    onStatus?.("A criar empresa…");
    try {
      const response = await fetch(`${apiBase.replace(/\/$/, "")}/v1/tenants`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ slug, name: tenantName.trim() }),
      });
      if (!response.ok) {
        onStatus?.("Não foi possível criar a empresa (slug em uso ou sem permissão).");
        return;
      }
      const data: Tenant = await response.json();
      onCreated(data);
      onStatus?.(`Empresa criada: ${data.name}`);
      setTenantName("");
    } catch {
      onStatus?.("Erro de rede ao criar empresa.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 shadow-sm">
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Criar empresa (primeira vez)</h2>
      <p className="text-xs leading-relaxed text-slate-600">
        Se o administrador já criou a sua empresa e adicionou o seu e-mail, não precisa deste passo — vá ao{" "}
        <strong className="text-slate-800">painel</strong>.
      </p>
      <Field
        label="Nome da empresa"
        htmlFor="entrada-empresa"
        hint="Nome visível para a equipa. O código interno é gerado automaticamente."
      >
        <Input
          id="entrada-empresa"
          value={tenantName}
          onChange={(e) => setTenantName(e.target.value)}
          placeholder="Ex.: Padaria do João"
          autoComplete="organization"
        />
      </Field>
      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" aria-live="polite">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Código interno (automático)</p>
        {generatedSlug ? (
          <code className="mt-1 inline-block rounded bg-slate-100 px-2 py-1 font-mono text-xs">{generatedSlug}</code>
        ) : (
          <p className="mt-1 text-xs text-slate-500">Escreva o nome da empresa para pré-visualizar o código.</p>
        )}
      </div>
      <Button type="submit" disabled={!token || !generatedSlug || loading}>
        {loading ? "A registar…" : "Registar empresa"}
      </Button>
    </form>
  );
}

"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { Card } from "../../components/ui/card";
import { CollapsibleSection } from "../../components/ui/collapsible-section";
import { Field } from "../../components/ui/field";
import { FluxoTreasuryShell } from "../../components/layout/fluxo-treasury-shell";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { StatusBanner } from "../../components/ui/status-banner";
import { CashflowPanel } from "../cashflow/CashflowPanel";
import { CashProjectionPanel } from "../projection/CashProjectionPanel";
import { FluxoRealIaExtensionsHub } from "./FluxoRealIaExtensionsHub";
import { FluxoProjetadoPaperclipHub } from "./FluxoProjetadoPaperclipHub";
import { TreasuryAiCopilotPanel, type TreasuryAiVariant } from "./TreasuryAiCopilotPanel";
import { slugifyCompanyName } from "../../lib/slugify";
import { loadFluxoSession, normalizeApiBase, saveFluxoSession } from "../../lib/session";

function inferStatusTone(msg: string): "neutral" | "success" | "error" | "warning" {
  if (/Falha|falha|erro|negad|não foi possível/i.test(msg)) return "error";
  if (/sucesso|preparada|Encontramos|realizado|carregad|Projeção|Empresa registrada/i.test(msg)) return "success";
  if (/antes|Aguardando|ainda não/i.test(msg)) return "warning";
  return "neutral";
}

type LoginResult = { access_token: string; user_id: string; expires_at: string };
type Tenant = { id: string; slug: string; name: string; created_at: string };

export type TreasuryAiFlowPageProps = {
  variant: TreasuryAiVariant;
  /** Hub de passos, automações, pesquisa multi-caixa e suporte (só fluxo realizado). */
  extensionsHub?: boolean;
};

export function TreasuryAiFlowPage({ variant, extensionsHub = false }: TreasuryAiFlowPageProps) {
  const [fluxoApiBase, setFluxoApiBase] = useState("http://localhost:8000");
  const [email, setEmail] = useState("admin@demo.com");
  const [password, setPassword] = useState("FluxoDemo!2025");
  const [token, setToken] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [currentTenantId, setCurrentTenantId] = useState("");
  /** Com hub ativo, reutiliza o mesmo fluxo de sessão que /entrada (evita formulário duplicado). */
  const integratedSession = extensionsHub;
  const [status, setStatus] = useState(
    integratedSession ? "" : "Ajuste a sessão abaixo se ainda não estiver ligado ao servidor.",
  );
  const [lastAgentTaskId, setLastAgentTaskId] = useState("");

  const api = () => normalizeApiBase(fluxoApiBase);

  useEffect(() => {
    const s = loadFluxoSession();
    setFluxoApiBase(s.apiBase || "http://localhost:8000");
    if (s.token) setToken(s.token);
    if (s.tenantId) setCurrentTenantId(s.tenantId);
    if (s.lastAgentTaskId) setLastAgentTaskId(s.lastAgentTaskId);
  }, []);

  const authHeader = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    }),
    [token],
  );

  const generatedTenantSlug = useMemo(() => slugifyCompanyName(tenantName), [tenantName]);

  const meta =
    variant === "realized"
      ? {
          eyebrow: extensionsHub ? "Seu caixa + ajuda inteligente" : "Fluxo realizado + IA",
          title: extensionsHub ? "Caixa realizado com guia simples e extensões" : "Caixa que já aconteceu, com copiloto inteligente",
          description: extensionsHub
            ? "Siga os passos no topo, confira movimentos abaixo e use o copiloto para cruzar números com documentos. Integrações (Paperclip) e opções avançadas ficam em secções recolhíveis — sem obrigar jargão técnico."
            : "Veja lançamentos e resumo do livro de caixa. Em seguida, una documentos e políticas à análise e prepare uma tarefa para o agente de tesouraria — sempre com revisão humana.",
          dataCardTitle: "Dados — livro de caixa",
          dataCardDescription: "Movimentos confirmados e resumo financeiro do tenant ativo.",
        }
      : extensionsHub
        ? {
            eyebrow: "Projeção — guia simples",
            title: "O que pode acontecer no caixa, com assistente e Paperclip opcional",
            description:
              "Números projetados abaixo vêm da API (não são “chute” da IA). O assistente resume e cruza com documentos; o Paperclip só entra se você já usa agentes — há atalho para abrir o painel local e ligação com Integrações.",
            dataCardTitle: "Dados — projeção e cenários",
            dataCardDescription:
              "Saldo previsto no horizonte escolhido. Cenários extra aparecem quando o servidor os guardar.",
          }
        : {
            eyebrow: "Fluxo projetado + IA",
            title: "Liquidez à frente, com copiloto inteligente",
            description:
              "Projeção agregada e cenários salvos. Use o copiloto para estruturar leituras de risco e oportunidade cruzando APIs e documentos internos.",
            dataCardTitle: "Dados — projeção e cenários",
            dataCardDescription: "Horizonte configurável, saldo projetado e persistência de cenários quando o servidor permitir.",
          };

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`${api()}/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      setStatus("Falha no login.");
      return;
    }
    const data: LoginResult = await response.json();
    setToken(data.access_token);
    saveFluxoSession({ token: data.access_token, apiBase: fluxoApiBase });
    setStatus("Login realizado com sucesso.");
  }

  async function handleCreateTenant(event: FormEvent) {
    event.preventDefault();
    const slug = slugifyCompanyName(tenantName);
    if (!slug) {
      setStatus("Informe o nome da empresa.");
      return;
    }
    const response = await fetch(`${api()}/v1/tenants`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({ slug, name: tenantName.trim() }),
    });
    if (!response.ok) {
      setStatus("Falha ao criar tenant.");
      return;
    }
    const data: Tenant = await response.json();
    setCurrentTenantId(data.id);
    saveFluxoSession({ tenantId: data.id });
    setStatus(`Empresa registrada: ${data.name}`);
  }

  return (
    <FluxoTreasuryShell eyebrow={meta.eyebrow} title={meta.title} description={meta.description}>
      {extensionsHub && variant === "realized" ? (
        <FluxoRealIaExtensionsHub lastAgentTaskId={lastAgentTaskId} />
      ) : null}
      {extensionsHub && variant === "projected" ? (
        <FluxoProjetadoPaperclipHub lastAgentTaskId={lastAgentTaskId} />
      ) : null}

      {integratedSession ? (
        <>
          <Card
            title="Conta e empresa"
            description="Já está autenticado neste site. O caixa e o copiloto usam a empresa que está ativa na sessão — o mesmo fluxo da página Entrada, sem repetir o formulário aqui."
          >
            {currentTenantId ? (
              <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-4 py-3 text-sm text-emerald-950">
                <p className="font-semibold text-emerald-900">Empresa ativa</p>
                <p className="mt-1 text-emerald-900/90">
                  Os dados abaixo correspondem ao tenant selecionado. Para mudar de empresa ou corrigir a sessão, use Entrada
                  ou o painel principal.
                </p>
                <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold">
                  <Link href="/" className="text-brand-700 underline-offset-2 hover:underline">
                    Ir ao início
                  </Link>
                  <Link href="/entrada" className="text-brand-700 underline-offset-2 hover:underline">
                    Conta e empresa
                  </Link>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
                <p className="font-semibold text-amber-900">Falta escolher a empresa</p>
                <p className="mt-1 text-amber-900/90">
                  A sessão está iniciada, mas ainda não há empresa associada. Associe ou crie uma em Entrada para carregar o
                  caixa nesta página.
                </p>
                <Link
                  href="/entrada"
                  className="mt-3 inline-flex rounded-lg bg-amber-800 px-3 py-2 text-xs font-bold text-white hover:bg-amber-900"
                >
                  Abrir Conta e empresa
                </Link>
              </div>
            )}

            <CollapsibleSection
              className="mt-6"
              title="Avançado: outra API, novo login ou registo manual"
              subtitle="Para desenvolvimento, suporte ou ambientes que não usam o guard global. Clientes finais normalmente não precisam abrir isto."
              defaultOpen={false}
            >
              <div className="grid gap-6 lg:grid-cols-2">
                <Field label="API" htmlFor="treasury-api">
                  <Input
                    id="treasury-api"
                    value={fluxoApiBase}
                    onChange={(e) => {
                      setFluxoApiBase(e.target.value);
                      saveFluxoSession({ apiBase: e.target.value });
                    }}
                    placeholder="http://localhost:8000"
                    autoComplete="url"
                  />
                </Field>
                <p className="flex items-end text-sm text-slate-600 lg:justify-end">
                  <Link href="/entrada" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                    Abrir Conta e empresa (login)
                  </Link>
                </p>
              </div>
              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <form onSubmit={handleLogin} className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                  <Field label="Email" htmlFor="treasury-email">
                    <Input id="treasury-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </Field>
                  <Field label="Senha" htmlFor="treasury-pw">
                    <Input
                      id="treasury-pw"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                  </Field>
                  <Button type="submit">Entrar</Button>
                </form>
                <form onSubmit={handleCreateTenant} className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                  <Field label="Nome da empresa" htmlFor="treasury-tenant">
                    <Input id="treasury-tenant" value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
                  </Field>
                  {generatedTenantSlug ? (
                    <p className="text-xs text-slate-600">
                      Código: <code className="rounded bg-white px-1 font-mono">{generatedTenantSlug}</code>
                    </p>
                  ) : null}
                  <Button type="submit" disabled={!token || !generatedTenantSlug}>
                    Registrar empresa
                  </Button>
                </form>
              </div>
            </CollapsibleSection>
          </Card>
        </>
      ) : (
        <Card
          title="Sessão nesta tela"
          description="Mesmo fluxo da página inicial: servidor, login e empresa. Os dados abaixo usam o tenant ativo."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <Field label="API" htmlFor="treasury-api">
              <Input
                id="treasury-api"
                value={fluxoApiBase}
                onChange={(e) => {
                  setFluxoApiBase(e.target.value);
                  saveFluxoSession({ apiBase: e.target.value });
                }}
                placeholder="http://localhost:8000"
                autoComplete="url"
              />
            </Field>
            <p className="flex items-end text-sm text-slate-600 lg:justify-end">
              <Link href="/entrada" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                Abrir Conta e empresa (login)
              </Link>
            </p>
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleLogin} className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4">
              <Field label="Email" htmlFor="treasury-email">
                <Input id="treasury-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Senha" htmlFor="treasury-pw">
                <Input
                  id="treasury-pw"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </Field>
              <Button type="submit">Entrar</Button>
            </form>
            <form onSubmit={handleCreateTenant} className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-4">
              <Field label="Nome da empresa" htmlFor="treasury-tenant">
                <Input id="treasury-tenant" value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
              </Field>
              {generatedTenantSlug ? (
                <p className="text-xs text-slate-600">
                  Código: <code className="rounded bg-white px-1 font-mono">{generatedTenantSlug}</code>
                </p>
              ) : null}
              <Button type="submit" disabled={!token || !generatedTenantSlug}>
                Registrar empresa
              </Button>
            </form>
          </div>
        </Card>
      )}

      <Card title={meta.dataCardTitle} description={meta.dataCardDescription}>
        {variant === "realized" ? (
          <CashflowPanel apiBase={api()} tenantId={currentTenantId} token={token} onNotify={setStatus} />
        ) : (
          <CashProjectionPanel apiBase={api()} tenantId={currentTenantId} token={token} onNotify={setStatus} />
        )}
      </Card>

      <Card
        title="Copiloto de tesouraria (IA)"
        description={
          extensionsHub
            ? variant === "realized"
              ? "Combine o que já está no caixa com trechos dos seus documentos. Se a sua organização usar Paperclip ou outro executor, a tarefa preparada em Integrações pode ser disparada depois — sempre com revisão humana."
              : "Focado no futuro do caixa: o assistente lê a projeção da API e os documentos que você indicar. Depois pode criar a tarefa e, se quiser, acionar o Paperclip — como no caixa realizado."
            : "Handoff para automação externa (Paperclip ou outro executor). A análise combina APIs de domínio com trechos dos seus documentos — sem prometer execução automática sem configuração."
        }
      >
        <TreasuryAiCopilotPanel
          apiBase={api()}
          tenantId={currentTenantId}
          token={token}
          variant={variant}
          onNotify={setStatus}
          audience={extensionsHub ? "lay" : "default"}
          onTaskCreated={extensionsHub ? setLastAgentTaskId : undefined}
        />
      </Card>

      {status.trim() ? <StatusBanner message={status} tone={inferStatusTone(status)} /> : null}
    </FluxoTreasuryShell>
  );
}

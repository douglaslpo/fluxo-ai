"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CollapsibleSection } from "../../components/ui/collapsible-section";
import { FluxoBootstrapPanel } from "../../features/auth/FluxoBootstrapPanel";
import { FluxoClientLoginPanel } from "../../features/auth/FluxoClientLoginPanel";
import { FluxoRegisterForm } from "../../features/auth/FluxoRegisterForm";
import { TenantCreateForm } from "../../features/auth/TenantCreateForm";
import { Card } from "../../components/ui/card";
import { StatusBanner } from "../../components/ui/status-banner";
import { safeNextPath } from "../../lib/auth-guard";
import { loadFluxoSession, normalizeApiBase, saveFluxoSession } from "../../lib/session";

function inferTone(msg: string): "neutral" | "success" | "error" | "warning" {
  if (/Falha|Erro|não foi|negad/i.test(msg)) return "error";
  if (/sucesso|criada|Sessão|Empresa criada/i.test(msg)) return "success";
  if (/Peça|ainda|confirme/i.test(msg)) return "warning";
  return "neutral";
}

type EntradaMode = "login" | "register";

const ADMIN_PORTAL_URL = process.env.NEXT_PUBLIC_FLUXO_ADMIN_URL?.trim() || "http://localhost:3001";

export default function EntradaPage() {
  const router = useRouter();
  const [apiBase, setApiBase] = useState("http://localhost:8000");
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState<EntradaMode>("login");

  useEffect(() => {
    const s = loadFluxoSession();
    if (s.apiBase) setApiBase(s.apiBase);
    if (s.token) {
      setToken(s.token);
      const nextRaw = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("next");
      if (nextRaw) {
        router.replace(safeNextPath(nextRaw));
      }
    }
  }, [router]);

  const base = () => normalizeApiBase(apiBase);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Fluxo AI</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Conta e empresa</h1>
          <p className="mt-2 text-sm text-slate-600">
            <strong className="text-slate-800">Entrar</strong> com e-mail e senha.{" "}
            <strong className="text-slate-800">Criar conta</strong> envia um pedido ao administrador global (admin-web)
            para aprovar antes de poder entrar. Depois pode associar ou criar a empresa aqui.
          </p>
          {token ? (
            <Link
              href="/"
              className="mt-4 inline-block text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
            >
              ← Voltar ao painel
            </Link>
          ) : (
            <p className="mt-4 text-xs text-slate-500">
              O painel principal exige sessão iniciada com <strong className="text-slate-700">e-mail e senha</strong>.
            </p>
          )}
          <p className="mt-3 text-center text-[11px] text-slate-500">
            É <strong className="text-slate-700">administrador da plataforma</strong>?{" "}
            <a
              href={ADMIN_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-700 underline-offset-2 hover:underline"
            >
              Abrir Admin global ↗
            </a>{" "}
            (aprovar pedidos de cadastro, empresas e integração Paperclip).
          </p>
        </div>

        <Card
          title="Acesso"
          description="Identidade única na API Fluxo: o mesmo utilizador serve para caixa, RAG e tarefas de agente no seu tenant."
        >
          <div className="mb-4 flex flex-wrap gap-2 rounded-lg bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
                mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
                mode === "register" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Criar conta
            </button>
          </div>

          {mode === "login" ? (
            <FluxoClientLoginPanel
              apiBase={apiBase}
              onApiBaseChange={setApiBase}
              onLoggedIn={(t) => {
                setToken(t);
                const nextRaw = new URLSearchParams(window.location.search).get("next");
                router.push(safeNextPath(nextRaw));
              }}
              onStatus={setStatus}
            />
          ) : (
            <FluxoRegisterForm
              apiBase={apiBase}
              onStatus={setStatus}
              onSuccess={() => setMode("login")}
            />
          )}
        </Card>

        <CollapsibleSection
          title="Primeira instalação (desenvolvimento)"
          subtitle="Só quando a base de dados ainda não tem utilizadores — cria o primeiro admin global."
          defaultOpen={false}
        >
          <FluxoBootstrapPanel
            apiBase={apiBase}
            onApiBaseChange={setApiBase}
            onDone={(t) => {
              setToken(t);
              const nextRaw = new URLSearchParams(window.location.search).get("next");
              router.push(safeNextPath(nextRaw));
            }}
            onStatus={setStatus}
          />
        </CollapsibleSection>

        {token ? (
          <Card
            title="Empresa"
            description="Só necessário se ainda não existir empresa associada ao seu utilizador nesta base."
          >
            <TenantCreateForm
              apiBase={base()}
              token={token}
              onCreated={(tenant) => {
                saveFluxoSession({ tenantId: tenant.id });
                setStatus(`Empresa pronta. A redirecionar…`);
                router.push("/");
              }}
              onStatus={setStatus}
            />
            <div className="mt-4 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-600">
                Já tem empresa?{" "}
                <Link href="/" className="font-semibold text-brand-700 hover:underline">
                  Abrir painel principal
                </Link>
              </p>
            </div>
          </Card>
        ) : null}

        {status ? <StatusBanner message={status} tone={inferTone(status)} /> : null}

        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          Fluxo + Paperclip: identidade e permissões na API Fluxo; Paperclip executa agentes com{" "}
          <code className="rounded bg-slate-100 px-1 font-mono text-[10px]">tenant_id</code> nas integrações. Ver{" "}
          <code className="rounded bg-slate-100 px-1 font-mono text-[10px]">docs/operations/identity-access-fluxo-paperclip.md</code>
          .
        </p>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { GettingStartedBanner } from "../components/home/getting-started-banner";
import { FluxoHomeShell } from "../components/layout/fluxo-home-shell";
import { HomeLiquidityDashboard } from "../features/dashboard/HomeLiquidityDashboard";
import { Card } from "../components/ui/card";
import { CollapsibleSection } from "../components/ui/collapsible-section";
import { NativeSelect } from "../components/ui/native-select";
import { StatusBanner } from "../components/ui/status-banner";
import { Button } from "../components/ui/button";
import { ArApPanel } from "../features/ar-ap/ArApPanel";
import { CashflowPanel } from "../features/cashflow/CashflowPanel";
import { CashProjectionPanel } from "../features/projection/CashProjectionPanel";
import { ReconciliationPanel } from "../features/reconciliation/ReconciliationPanel";
import { RagAgentHandoffCard } from "../features/integrations/RagAgentHandoffCard";
import { RetrievedChunksList } from "../features/rag/RetrievedChunksList";
import type { RetrievalChunk } from "../lib/domain/rag";
import { bearerHeaders } from "../lib/domain/http-result";
import { loadFluxoSession, normalizeApiBase, saveFluxoSession } from "../lib/session";

function inferStatusTone(msg: string): "neutral" | "success" | "error" | "warning" {
  if (/Falha|falha|erro|negad/i.test(msg)) return "error";
  if (
    /sucesso|OK|carregad|criad|realizado|Tenant criado|Empresa|Transa|título|Projeção|cenário|Retrieval|chunks|tarefa|assistente|contexto|documento|Encontramos|trecho|Sugestão carregada/i.test(
      msg,
    )
  )
    return "success";
  if (/Crie um tenant|antes|Aguardando|não definido|nenhum|sessão/i.test(msg)) return "warning";
  return "neutral";
}

type Tenant = {
  id: string;
  slug: string;
  name: string;
  created_at: string;
};

export default function HomePage() {
  const router = useRouter();
  const [fluxoApiBase, setFluxoApiBase] = useState("http://localhost:8000");
  const [token, setToken] = useState("");
  const [currentTenantId, setCurrentTenantId] = useState("");
  /** True após o primeiro GET /v1/tenants/my completar (evita usar tenant obsoleto da sessão). */
  const [tenantsLoaded, setTenantsLoaded] = useState(false);
  const [myTenants, setMyTenants] = useState<Tenant[]>([]);
  const [retrievalQuery, setRetrievalQuery] = useState("financeiro");
  const [retrievalMicroArea, setRetrievalMicroArea] = useState("");
  const [retrievedChunks, setRetrievedChunks] = useState<RetrievalChunk[]>([]);
  const [status, setStatus] = useState("Aguardando ação.");

  const api = () => normalizeApiBase(fluxoApiBase);

  /** Só envia `tenant_id` à API quando pertence ao utilizador ativo (`GET /v1/tenants/my`). */
  const effectiveTenantId = useMemo(() => {
    if (!tenantsLoaded || !token) return "";
    if (!currentTenantId) return "";
    if (!myTenants.some((t) => t.id === currentTenantId)) return "";
    return currentTenantId;
  }, [tenantsLoaded, token, currentTenantId, myTenants]);

  useEffect(() => {
    const s = loadFluxoSession();
    setFluxoApiBase(s.apiBase || "http://localhost:8000");
    if (s.token) setToken(s.token);
    if (s.tenantId) setCurrentTenantId(s.tenantId);
  }, []);

  /** Empresas às quais o utilizador tem acesso (multi-tenant). Tenant ativo = sempre uma destas. */
  useEffect(() => {
    if (!token) {
      setMyTenants([]);
      setTenantsLoaded(true);
      return;
    }
    const base = normalizeApiBase(fluxoApiBase);
    let cancelled = false;
    setTenantsLoaded(false);
    (async () => {
      try {
        const r = await fetch(`${base}/v1/tenants/my`, { headers: bearerHeaders(token) });
        if (!r.ok || cancelled) {
          if (!cancelled) {
            setMyTenants([]);
            setTenantsLoaded(true);
          }
          return;
        }
        const list = (await r.json()) as Tenant[];
        if (cancelled) return;
        setMyTenants(list);
        if (list.length === 0) {
          setCurrentTenantId("");
          saveFluxoSession({ tenantId: "" });
        } else {
          setCurrentTenantId((prev) => {
            if (prev && list.some((t) => t.id === prev)) return prev;
            const next = list[0].id;
            saveFluxoSession({ tenantId: next });
            return next;
          });
        }
        setTenantsLoaded(true);
      } catch {
        if (!cancelled) {
          setMyTenants([]);
          setTenantsLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, fluxoApiBase]);

  const tenantHeaderAside =
    token ? (
      <div className="space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Empresa ativa</p>
        <p className="text-[11px] leading-snug text-slate-500">
          A empresa ativa é sempre uma das que o servidor devolve para <strong>este utilizador</strong> em{" "}
          <code className="text-[10px]">/v1/tenants/my</code>. Troque aqui se tiver mais de uma.
        </p>
        {myTenants.length > 1 ? (
          <NativeSelect
            aria-label="Empresa ativa (trocar tenant)"
            value={currentTenantId}
            onChange={(e) => {
              const id = e.target.value;
              setCurrentTenantId(id);
              saveFluxoSession({ tenantId: id || "" });
            }}
            className="min-w-[200px] max-w-[min(100%,280px)] text-xs"
          >
            <option value="">Escolha a empresa…</option>
            {myTenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        {myTenants.length === 1 ? (
          <p className="max-w-[280px] text-sm font-semibold text-slate-800">{myTenants[0].name}</p>
        ) : null}
        {myTenants.length === 0 && currentTenantId ? (
          <p className="max-w-[260px] text-xs text-slate-600">
            Empresa na sessão:{" "}
            <code className="rounded bg-slate-200 px-1 font-mono text-[10px]">{currentTenantId.slice(0, 8)}…</code>
            <span className="mt-1 block text-slate-500">Se a lista não carregar, confira a API e o token.</span>
          </p>
        ) : null}
        {myTenants.length === 0 && !currentTenantId ? (
          <p className="max-w-[260px] text-xs text-amber-900">
            Sem empresa associada —{" "}
            <Link href="/entrada" className="font-semibold text-brand-800 underline">
              abra Conta e empresa
            </Link>{" "}
            ou peça ao administrador para o adicionar a uma empresa.
          </p>
        ) : null}
        <p className="text-[10px] text-slate-400">
          Servidor:{" "}
          <button
            type="button"
            className="font-mono text-brand-700 underline-offset-2 hover:underline"
            onClick={() => {
              window.location.href = "/entrada";
            }}
          >
            alterar em Conta
          </button>
        </p>
      </div>
    ) : undefined;

  return (
    <FluxoHomeShell headerAside={tenantHeaderAside}>
      <GettingStartedBanner />

      <HomeLiquidityDashboard
        apiBase={api()}
        tenantId={effectiveTenantId}
        token={token}
        tenantBootstrapDone={tenantsLoaded}
      />

      <Card
        id="caixa"
        title="Caixa — entradas e saídas"
        description="Livro de caixa: o que já entrou e saiu. Use os botões para testar ou carregar dados. Para dados + documentos + IA, abra Caixa + IA no menu."
      >
        <CashflowPanel apiBase={api()} tenantId={effectiveTenantId} token={token} onNotify={setStatus} />
      </Card>

      <Card
        id="ar-ap"
        title="A receber e a pagar (títulos)"
        description="Contas a receber (clientes) e contas a pagar (fornecedores). Na baixa ou liquidação, o sistema pode vincular o título a um lançamento no caixa."
      >
        <ArApPanel apiBase={api()} tenantId={effectiveTenantId} token={token} onNotify={setStatus} />
      </Card>

      <Card
        id="projecao"
        title="Projeção — visão dos próximos dias"
        description="Caixa histórico + o que vence no horizonte (ex.: 30 dias). Pode guardar cenários para comparar quando o servidor permitir."
      >
        <CashProjectionPanel apiBase={api()} tenantId={effectiveTenantId} token={token} onNotify={setStatus} />
      </Card>

      <CollapsibleSection
        id="conciliacao"
        title="Conciliar extrato com o caixa"
        subtitle="Importe o extrato (OFX ou CSV), escolha cada linha e ligue ao movimento já registado em Caixa. Opções técnicas ficam em Avançado."
        defaultOpen={false}
      >
        <ReconciliationPanel apiBase={api()} tenantId={effectiveTenantId} token={token} onNotify={setStatus} />
      </CollapsibleSection>

      <div id="status" className="scroll-mt-32 space-y-4">
        <StatusBanner message={status} tone={inferStatusTone(status)} />
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
          <p>
            <span className="font-semibold text-slate-800">Empresa ativa no sistema:</span>{" "}
            {effectiveTenantId ? (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">{effectiveTenantId}</code>
            ) : (
              <span className="text-amber-800">
                nenhuma —{" "}
                <Link href="/entrada" className="font-semibold text-brand-700 underline">
                  Conta e empresa
                </Link>
              </span>
            )}
          </p>
          {token ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-500">Sessão ativa.</span>
              <Button
                type="button"
                variant="outline"
                className="text-xs"
                onClick={() => {
                  saveFluxoSession({ token: "", tenantId: "" });
                  setToken("");
                  setCurrentTenantId("");
                  setMyTenants([]);
                  setTenantsLoaded(true);
                  setStatus("Sessão terminada.");
                  router.push("/entrada");
                }}
              >
                Sair
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <Card
        id="assistente"
        title="Assistente inteligente"
        description="Busca trechos nos documentos da empresa e pode preparar uma tarefa para automação (integração técnica em “Assistente e integrações”). Você não precisa saber como a IA funciona por dentro — use como apoio à decisão."
      >
        <RagAgentHandoffCard
          apiBase={api()}
          tenantId={effectiveTenantId}
          token={token}
          retrievalQuery={retrievalQuery}
          retrievalMicroArea={retrievalMicroArea}
          onQueryChange={setRetrievalQuery}
          onMicroAreaChange={setRetrievalMicroArea}
          onNotify={setStatus}
          onRetrievedChunksChange={setRetrievedChunks}
        />
        <div className="mt-8 border-t border-slate-100 pt-6">
          <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-slate-500">Trechos usados na última busca</h3>
          <p className="mb-4 text-xs text-slate-500">
            Textos dos documentos que o assistente considerou. Ajuda a conferir se o contexto faz sentido antes de seguir.
          </p>
          <RetrievedChunksList chunks={retrievedChunks} />
        </div>
      </Card>

      <p className="text-center text-[11px] text-slate-500">
        Admin global da plataforma (empresas, utilizadores, tickets, Paperclip) — aplicação{" "}
        <strong className="text-slate-700">admin-web</strong>.
      </p>
    </FluxoHomeShell>
  );
}

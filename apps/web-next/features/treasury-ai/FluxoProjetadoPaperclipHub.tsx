"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { CollapsibleSection } from "../../components/ui/collapsible-section";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { loadFluxoSession, normalizeApiBase, saveFluxoSession } from "../../lib/session";

const CHECKLIST_KEY = "fluxoai_ext_automation_checklist_projected_v1";

type ChecklistState = Record<string, boolean>;

const PROJECTED_STEPS: { id: string; label: string; docHint: string }[] = [
  {
    id: "login_tenant",
    label: "Sessão e empresa ativas (esta página ou /entrada).",
    docHint: "docs/operations/identity-access-fluxo-paperclip.md",
  },
  {
    id: "projection_visible",
    label: "Gráfico ou tabela de projeção visível abaixo (dados da API Fluxo).",
    docHint: "docs/fluxo-de-caixa/guia-cliente-realizado-vs-projetado.md",
  },
  {
    id: "copilot_task",
    label: "Assistente atualizado e tarefa criada quando quiser ligar ao agente.",
    docHint: "docs/fluxo-de-caixa/agente-treasury-ai-copilot.md",
  },
  {
    id: "paperclip_open",
    label: "Paperclip a correr localmente e acessível (painel web + API que a Fluxo chama).",
    docHint: "docs/operations/fluxo-paperclip-full-stack.md",
  },
];

function loadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

function looksLikeAgentTaskId(raw: string): boolean {
  const s = raw.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

export type FluxoProjetadoPaperclipHubProps = {
  lastAgentTaskId?: string;
};

/**
 * Guia simples para /fluxo-projetado-ia: projeção + Paperclip, sem jargão desnecessário.
 */
export function FluxoProjetadoPaperclipHub({ lastAgentTaskId = "" }: FluxoProjetadoPaperclipHubProps) {
  const [paperclipUiUrl, setPaperclipUiUrl] = useState("");
  const [checklist, setChecklist] = useState<ChecklistState>({});
  const [hint, setHint] = useState("");

  useEffect(() => {
    const s = loadFluxoSession();
    setPaperclipUiUrl(s.paperclipUiUrl || "");
    setChecklist(loadJson(CHECKLIST_KEY, {}));
  }, []);

  const integrationsHref = useMemo(() => {
    const id = lastAgentTaskId.trim();
    if (id && looksLikeAgentTaskId(id)) return `/agentes?task=${encodeURIComponent(id)}`;
    return "/agentes";
  }, [lastAgentTaskId]);

  const paperclipDashboardHref = useMemo(() => {
    const base = normalizeApiBase(paperclipUiUrl || loadFluxoSession().paperclipUiUrl);
    return `${base}/`;
  }, [paperclipUiUrl]);

  const persistPaperclipUrl = useCallback(() => {
    const n = normalizeApiBase(paperclipUiUrl);
    setPaperclipUiUrl(n);
    saveFluxoSession({ paperclipUiUrl: n });
    setHint("Endereço do Paperclip guardado neste computador.");
    window.setTimeout(() => setHint(""), 4000);
  }, [paperclipUiUrl]);

  const toggleCheck = useCallback((id: string) => {
    setChecklist((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveJson(CHECKLIST_KEY, next);
      return next;
    });
  }, []);

  const checklistProgress = useMemo(() => {
    const done = PROJECTED_STEPS.filter((s) => checklist[s.id]).length;
    return `${done}/${PROJECTED_STEPS.length}`;
  }, [checklist]);

  return (
    <div className="space-y-6">
      {lastAgentTaskId.trim() && looksLikeAgentTaskId(lastAgentTaskId) ? (
        <div className="rounded-xl border border-sky-200/90 bg-sky-50/90 px-4 py-3 text-sm text-sky-950 shadow-sm">
          <p className="font-semibold text-sky-900">Tarefa preparada (projeção)</p>
          <p className="mt-1 text-sky-900/90">
            O próximo passo é a equipa técnica (ou você, se já tiver o Paperclip) acionar o agente. O link abaixo abre
            Integrações com o ID já preenchido.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href={integrationsHref}
              className="inline-flex rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-sky-800"
            >
              Abrir Integrações com esta tarefa
            </Link>
            <code className="rounded bg-white/80 px-2 py-1 font-mono text-[11px] text-sky-950">
              {lastAgentTaskId.slice(0, 8)}…{lastAgentTaskId.slice(-4)}
            </code>
          </div>
        </div>
      ) : null}

      <Card
        title="O que é esta página? (em linguagem simples)"
        description="Aqui você vê uma estimativa do caixa nos próximos dias ou semanas — não é promessa de futuro, é um cenário com base nos dados que já estão no sistema. O assistente ajuda a ler números e documentos; o Paperclip é a ferramenta separada onde o &quot;agente&quot; trabalha, se estiver ligado."
      >
        <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed text-slate-700">
          <li>
            <strong className="text-slate-900">Você não precisa instalar nada</strong> para ver a projeção — só de ter sessão e
            empresa como no resto do site.
          </li>
          <li>
            <strong className="text-slate-900">Paperclip</strong> é opcional: serve para quem já usa ou testa automações com
            agentes. Se não usar, ignore os botões &quot;acionar Paperclip&quot;.
          </li>
          <li>
            Dúvidas sobre conceitos:{" "}
            <Link href="/conceitos" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
              Guia do fluxo
            </Link>
            .
          </li>
        </ul>
      </Card>

      <Card
        title="4 passos — do número à automação"
        description="Siga na ordem. Pode marcar cada item quando estiver pronto (fica guardado só no seu navegador)."
      >
        <ol className="list-inside list-decimal space-y-3 text-sm leading-relaxed text-slate-700">
          <li>
            <span className="font-semibold text-slate-900">Entre e escolha a empresa</span> — igual à página{" "}
            <Link href="/entrada" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
              Conta e empresa
            </Link>
            .
          </li>
          <li>
            <span className="font-semibold text-slate-900">Veja a projeção</span> no cartão de dados abaixo (curvas, saldo
            previsto).
          </li>
          <li>
            <span className="font-semibold text-slate-900">Use o assistente</span> para resumir e buscar nos documentos; depois
            &quot;criar tarefa&quot; se quiser enviar trabalho ao agente.
          </li>
          <li>
            <span className="font-semibold text-slate-900">Paperclip</span> — abra o painel (botão abaixo), confira se o agente
            está ativo e use{" "}
            <Link href={integrationsHref} className="font-semibold text-brand-700 underline-offset-2 hover:underline">
              Integrações
            </Link>{" "}
            para o envio técnico.
          </li>
        </ol>
      </Card>

      <Card
        title="Ligação rápida ao Paperclip (local)"
        description="Por omissão usamos http://localhost:5173 (interface Vite do Paperclip). Altere só se o seu ambiente usar outra porta."
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field
            label="Endereço do painel Paperclip"
            htmlFor="paperclip-ui-url"
            hint="Abre num novo separador. Não substitui a configuração da API Fluxo (variáveis FLUXO_PAPERCLIP_*)."
          >
            <Input
              id="paperclip-ui-url"
              value={paperclipUiUrl}
              onChange={(e) => setPaperclipUiUrl(e.target.value)}
              placeholder="http://localhost:5173"
              autoComplete="url"
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={persistPaperclipUrl}>
              Guardar endereço
            </Button>
            <a
              href={paperclipDashboardHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50"
            >
              Abrir Paperclip ↗
            </a>
          </div>
        </div>
        {hint ? <p className="mt-3 text-sm font-medium text-brand-800">{hint}</p> : null}
        <p className="mt-3 text-xs text-slate-500">
          Opcional no projeto: defina <code className="rounded bg-slate-100 px-1">NEXT_PUBLIC_FLUXO_PAPERCLIP_UI_URL</code> no{" "}
          <code className="rounded bg-slate-100 px-1">.env.local</code> do Next para um valor por equipa.
        </p>
      </Card>

      <CollapsibleSection
        title="Checklist para equipas (projeção + agente)"
        subtitle="Alinhar dados e ferramentas antes de demonstrar ao cliente final."
        defaultOpen={false}
      >
        <p className="text-sm text-slate-600">
          Progresso: <span className="font-semibold text-slate-900">{checklistProgress}</span> marcados.
        </p>
        <ul className="mt-4 space-y-3">
          {PROJECTED_STEPS.map((step) => (
            <li key={step.id} className="flex gap-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                checked={!!checklist[step.id]}
                onChange={() => toggleCheck(step.id)}
                id={`proj-chk-${step.id}`}
              />
              <label htmlFor={`proj-chk-${step.id}`} className="cursor-pointer text-sm text-slate-700">
                <span className="font-medium text-slate-900">{step.label}</span>
                <span className="mt-1 block text-xs text-slate-500">Doc: {step.docHint}</span>
              </label>
            </li>
          ))}
        </ul>
      </CollapsibleSection>

      <Card
        title="Comparar com o caixa já realizado"
        description="Se quiser cruzar o que já passou com o que está projetado, use a outra página do mesmo estilo."
      >
        <p className="text-sm text-slate-600">
          O fluxo é parecido: dados na API, assistente e opcionalmente Paperclip. A diferença é só o tipo de informação (passado
          vs. futuro).
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/fluxo-real-ia"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50"
          >
            Ir para Caixa real + IA
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
          >
            Ir ao painel inicial
          </Link>
        </div>
      </Card>
    </div>
  );
}

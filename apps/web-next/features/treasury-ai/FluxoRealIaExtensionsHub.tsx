"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { CollapsibleSection } from "../../components/ui/collapsible-section";
import { Field } from "../../components/ui/field";

const SURVEY_KEY = "fluxoai_multi_caixa_survey_v1";
const CHECKLIST_KEY = "fluxoai_ext_automation_checklist_v1";

export type MultiCaixaSurvey = {
  outletCount: string;
  statementPreference: string;
  closeDayNotes: string;
  helpWanted: string;
  orgModel: string;
  updatedAt: string;
};

const defaultSurvey = (): MultiCaixaSurvey => ({
  outletCount: "",
  statementPreference: "",
  closeDayNotes: "",
  helpWanted: "",
  orgModel: "",
  updatedAt: "",
});

type ChecklistState = Record<string, boolean>;

const AUTOMATION_STEPS: { id: string; label: string; docHint: string }[] = [
  {
    id: "login_tenant",
    label: "Login e empresa ativos na sessão (esta página ou /entrada).",
    docHint: "docs/operations/identity-access-fluxo-paperclip.md",
  },
  {
    id: "cash_data",
    label: "Caixa com movimentos ou dados de demonstração carregados.",
    docHint: "docs/fluxo-de-caixa/guia-cliente-realizado-vs-projetado.md",
  },
  {
    id: "task_created",
    label: "Tarefa do copiloto criada e, se aplicável, disparo em /agentes.",
    docHint: "docs/fluxo-de-caixa/agente-treasury-ai-copilot.md",
  },
  {
    id: "paperclip_plugins",
    label: "Paperclip com plugins treasury-read + ai-bridge (ambiente integrado).",
    docHint: "docs/integrations/paperclip-fluxo-real-ia-agentes.md",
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

/** UUID v4 (flexível) para query ?task= */
function looksLikeAgentTaskId(raw: string): boolean {
  const s = raw.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

export type FluxoRealIaExtensionsHubProps = {
  /** Última tarefa do copiloto (sessionStorage + atualização em tempo real). */
  lastAgentTaskId?: string;
};

/**
 * Hub de extensões, pesquisa multi-caixa e suporte — rota /fluxo-real-ia.
 */
export function FluxoRealIaExtensionsHub({ lastAgentTaskId = "" }: FluxoRealIaExtensionsHubProps) {
  const [survey, setSurvey] = useState<MultiCaixaSurvey>(defaultSurvey);
  const [checklist, setChecklist] = useState<ChecklistState>({});
  const [savedHint, setSavedHint] = useState("");

  useEffect(() => {
    setSurvey(loadJson(SURVEY_KEY, defaultSurvey()));
    setChecklist(loadJson(CHECKLIST_KEY, {}));
  }, []);

  const persistSurvey = useCallback((next: MultiCaixaSurvey) => {
    const withTime = { ...next, updatedAt: new Date().toISOString() };
    setSurvey(withTime);
    saveJson(SURVEY_KEY, withTime);
    setSavedHint("Respostas guardadas neste navegador.");
    window.setTimeout(() => setSavedHint(""), 4000);
  }, []);

  const toggleCheck = useCallback((id: string) => {
    setChecklist((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveJson(CHECKLIST_KEY, next);
      return next;
    });
  }, []);

  const exportSurvey = useCallback(() => {
    const blob = new Blob([JSON.stringify({ survey, checklist, exportedAt: new Date().toISOString() }, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `fluxo-pesquisa-multi-caixa-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setSavedHint("Arquivo JSON baixado — pode enviar para a equipe de produto ou suporte.");
    window.setTimeout(() => setSavedHint(""), 5000);
  }, [survey, checklist]);

  const clearSurvey = useCallback(() => {
    const empty = defaultSurvey();
    setSurvey(empty);
    saveJson(SURVEY_KEY, empty);
    setSavedHint("Pesquisa limpa neste navegador.");
    window.setTimeout(() => setSavedHint(""), 3000);
  }, []);

  const checklistProgress = useMemo(() => {
    const done = AUTOMATION_STEPS.filter((s) => checklist[s.id]).length;
    return `${done}/${AUTOMATION_STEPS.length}`;
  }, [checklist]);

  const integrationsHref = useMemo(() => {
    const id = lastAgentTaskId.trim();
    if (id && looksLikeAgentTaskId(id)) return `/agentes?task=${encodeURIComponent(id)}`;
    return "/agentes";
  }, [lastAgentTaskId]);

  return (
    <div className="space-y-6">
      {lastAgentTaskId.trim() && looksLikeAgentTaskId(lastAgentTaskId) ? (
        <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-950 shadow-sm">
          <p className="font-semibold text-emerald-900">Tarefa do copiloto pronta</p>
          <p className="mt-1 text-emerald-900/90">
            Já pode continuar em Integrações para disparar o agente (ex.: Paperclip), com o ID correto pré-preenchido.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href={integrationsHref}
              className="inline-flex rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800"
            >
              Ir para Integrações com esta tarefa
            </Link>
            <code className="rounded bg-white/80 px-2 py-1 font-mono text-[11px] text-emerald-950">
              {lastAgentTaskId.slice(0, 8)}…{lastAgentTaskId.slice(-4)}
            </code>
          </div>
        </div>
      ) : null}

      <Card
        title="Começar em 4 passos (sem jargão)"
        description="Esta página junta o que já aconteceu no caixa com sugestões da IA. Nada substitui a sua conferência: a ideia é organizar e preparar integrações."
      >
        <ol className="list-inside list-decimal space-y-3 text-sm leading-relaxed text-slate-700">
          <li>
            <span className="font-semibold text-slate-900">Confirme a empresa</span> — se já entrou no site, a sessão está
            ativa; no cartão “Conta e empresa” verifique se há empresa selecionada. Só em ambiente técnico precisa de abrir
            “Avançado” para mudar a API ou voltar a entrar.
          </li>
          <li>
            <span className="font-semibold text-slate-900">Veja o caixa</span> —{" "}
            <Link href="/#caixa" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
              abrir Caixa na página inicial
            </Link>{" "}
            se preferir o contexto completo da empresa.
          </li>
          <li>
            <span className="font-semibold text-slate-900">Busque nos documentos</span> — no copiloto, use palavras do seu dia a
            dia (fornecedor, política de despesas, horário de fecho).
          </li>
          <li>
            <span className="font-semibold text-slate-900">Prepare a tarefa</span> — depois, em{" "}
            <Link href={integrationsHref} className="font-semibold text-brand-700 underline-offset-2 hover:underline">
              Integrações
            </Link>
            , pode disparar o agente externo (ex.: Paperclip), se estiver configurado
            {lastAgentTaskId.trim() && looksLikeAgentTaskId(lastAgentTaskId) ? " (o link leva a tarefa atual)." : "."}
          </li>
        </ol>
        <p className="mt-4 text-xs text-slate-500">
          Conceitos:{" "}
          <Link href="/conceitos" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
            Guia do fluxo
          </Link>
          .
        </p>
      </Card>

      <CollapsibleSection
        id="fluxo-automacoes"
        title="Automações e extensões da aplicação"
        subtitle="Checklist para equipas e suporte: alinhar dados, tarefa e plugins antes de prometer IA automática ao cliente."
        defaultOpen={false}
      >
        <p className="text-sm text-amber-800">
          Preparar tarefa não executa o agente sozinho: a execução externa só acontece após o{" "}
          <strong>dispatch em Integrações</strong>, com plugins e credenciais configurados.
        </p>
        <p className="text-sm text-slate-600">
          Progresso do checklist: <span className="font-semibold text-slate-900">{checklistProgress}</span> concluídos.
        </p>
        <ul className="mt-4 space-y-3">
          {AUTOMATION_STEPS.map((step) => (
            <li key={step.id} className="flex gap-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                checked={!!checklist[step.id]}
                onChange={() => toggleCheck(step.id)}
                id={`chk-${step.id}`}
              />
              <label htmlFor={`chk-${step.id}`} className="cursor-pointer text-sm text-slate-700">
                <span className="font-medium text-slate-900">{step.label}</span>
                <span className="mt-1 block text-xs text-slate-500">Referência no repositório: {step.docHint}</span>
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">
          Plugins Paperclip de referência:{" "}
          <code className="rounded bg-white px-1">plugin-fluxo-treasury-read</code>,{" "}
          <code className="rounded bg-white px-1">plugin-fluxo-ai-bridge</code>,{" "}
          <code className="rounded bg-white px-1">plugin-fluxo-reconciliation</code> (conciliação).
        </p>
      </CollapsibleSection>

      <CollapsibleSection
        id="pesquisa-multi-caixa"
        title="Pesquisa: vários caixas ou lojas"
        subtitle="Ajude-nos a desenhar multi-caixa — as respostas ficam só no seu navegador até exportar."
        defaultOpen={false}
      >
        <p className="text-sm text-slate-600">
          O produto hoje trata principalmente <strong>um livro de caixa por empresa</strong>. Queremos saber como você opera com
          vários pontos (lojas, PDVs, cofres) para priorizar melhorias.
        </p>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <Field label="Quantos pontos precisa acompanhar separadamente?" htmlFor="survey-outlets">
            <select
              id="survey-outlets"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              value={survey.outletCount}
              onChange={(e) => persistSurvey({ ...survey, outletCount: e.target.value })}
            >
              <option value="">Escolha…</option>
              <option value="1">Apenas um</option>
              <option value="2-5">2 a 5</option>
              <option value="6+">6 ou mais</option>
              <option value="skip">Prefiro não dizer</option>
            </select>
          </Field>
          <Field label="Extrato do banco: o que prefere?" htmlFor="survey-statement">
            <select
              id="survey-statement"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              value={survey.statementPreference}
              onChange={(e) => persistSurvey({ ...survey, statementPreference: e.target.value })}
            >
              <option value="">Escolha…</option>
              <option value="consolidado">Um extrato consolidado</option>
              <option value="por_loja">Um extrato por loja / conta</option>
              <option value="misto">Misto (depende do mês)</option>
              <option value="nao_sei">Ainda não sei</option>
            </select>
          </Field>
          <Field label="No sistema, você imagina…" htmlFor="survey-org" className="md:col-span-2">
            <select
              id="survey-org"
              className="w-full max-w-md rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              value={survey.orgModel}
              onChange={(e) => persistSurvey({ ...survey, orgModel: e.target.value })}
            >
              <option value="">Escolha…</option>
              <option value="single">Uma empresa com um caixa único</option>
              <option value="multi_tenant">Várias empresas (cada loja como empresa)</option>
              <option value="labels">Uma empresa com etiquetas / centros de custo por loja</option>
              <option value="unsure">Não tenho certeza</option>
            </select>
          </Field>
          <Field label="Como você fecha o caixa hoje? (opcional)" htmlFor="survey-close" className="md:col-span-2">
            <textarea
              id="survey-close"
              rows={3}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              placeholder="Ex.: conferência manual por loja às 20h, planilha central, etc."
              value={survey.closeDayNotes}
              onChange={(e) => setSurvey((s) => ({ ...s, closeDayNotes: e.target.value }))}
              onBlur={(e) => persistSurvey({ ...survey, closeDayNotes: e.target.value })}
            />
          </Field>
          <Field label="O que mais ajudaria no produto? (opcional)" htmlFor="survey-help" className="md:col-span-2">
            <textarea
              id="survey-help"
              rows={3}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              placeholder="Relatórios, permissões, conciliação por loja…"
              value={survey.helpWanted}
              onChange={(e) => setSurvey((s) => ({ ...s, helpWanted: e.target.value }))}
              onBlur={(e) => persistSurvey({ ...survey, helpWanted: e.target.value })}
            />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => persistSurvey({ ...survey })}>
            Guardar agora
          </Button>
          <Button type="button" variant="outline" onClick={exportSurvey}>
            Exportar JSON
          </Button>
          <Button type="button" variant="outline" onClick={clearSurvey}>
            Limpar pesquisa
          </Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Privacidade: os dados ficam locais até a exportação. Revise o JSON antes de compartilhar e não envie dados pessoais sem
          consentimento explícito.
        </p>
        {survey.updatedAt ? (
          <p className="mt-2 text-xs text-slate-500">Última gravação local: {new Date(survey.updatedAt).toLocaleString("pt-BR")}</p>
        ) : null}
        {savedHint ? <p className="mt-2 text-sm font-medium text-brand-800">{savedHint}</p> : null}
      </CollapsibleSection>

      <Card
        title="Suporte à aplicação"
        description="Antes de abrir um pedido, estes dados aceleram o diagnóstico (sem partilhar senhas)."
      >
        <ul className="list-inside list-disc space-y-2 text-sm text-slate-700">
          <li>Endereço da API em uso (campo “API” nesta página).</li>
          <li>
            Identificador da empresa (tenant) — pode copiar da sessão ou do painel de agentes quando existir tarefa criada.
          </li>
          <li>
            Último identificador de tarefa do copiloto (aparece após “Preparar tarefa”) e captura de tela do erro, se houver.
          </li>
          <li>
            Documentação interna:{" "}
            <code className="rounded bg-slate-100 px-1 text-xs">docs/product/fluxo-real-ia-melhorias-iteracao.md</code>
          </li>
        </ul>
        <p className="mt-4 text-sm text-slate-600">
          Stack local completa (Fluxo + Paperclip): ver{" "}
          <code className="rounded bg-slate-100 px-1 text-xs">docs/operations/fluxo-paperclip-full-stack.md</code>.
        </p>
      </Card>
    </div>
  );
}

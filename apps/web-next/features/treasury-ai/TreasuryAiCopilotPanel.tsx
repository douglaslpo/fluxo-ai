"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "../../components/ui/button";
import { CollapsibleSection } from "../../components/ui/collapsible-section";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import {
  createAgentTask,
  dispatchAgentTask,
  getRecommendedLlmProvider,
  type RecommendedProvider,
} from "../../lib/domain/agents";
import {
  TREASURY_AI_COPILOT_AGENT_KEY,
  TREASURY_AI_PLAYBOOK_PRESETS,
  TREASURY_AI_TASK_TYPES,
} from "../../lib/domain/agents/treasury-ai";
import { listCashTransactions, getFinancialSummary } from "../../lib/domain/cashflow";
import { getCashProjection } from "../../lib/domain/cash-projection";
import { retrieveRagChunks, type RetrievalChunk } from "../../lib/domain/rag";
import { loadFluxoSession, saveFluxoSession } from "../../lib/session";
import { buildProjectedCopilotInsights, buildRealizedCopilotInsights } from "../../lib/treasury/copilot-insights";
import { RetrievedChunksList } from "../rag/RetrievedChunksList";

export type TreasuryAiVariant = "realized" | "projected";

const COPY: Record<
  TreasuryAiVariant,
  {
    title: string;
    lead: string;
    bullets: string[];
    defaultRetrievalQuery: string;
  }
> = {
  realized: {
    title: "Copiloto — caixa já realizado",
    lead:
      "Use quando quiser cruzar o que já movimentou no caixa com políticas e documentos da empresa. A IA não substitui conferência humana: organiza leitura e prepara handoff para automação.",
    bullets: [
      "Prioriza GET /cash-transactions e /financial-summary; pode estender a títulos e conciliação.",
      "Combine números com trechos de política (RAG) antes de disparar o agente externo.",
      "Ideal para padrões de gasto, sazonalidade observada e alertas de coerência.",
    ],
    defaultRetrievalQuery: "movimentos caixa entradas saidas categorias conciliacao",
  },
  projected: {
    title: "Copiloto — fluxo projetado",
    lead:
      "Focado em horizonte futuro: saldo projetado, vencimentos e cenários salvos. A leitura apoia decisões de tesouraria (adiantar recebíveis, postergar pagamentos) com transparência de fontes.",
    bullets: [
      "Prioriza GET /cash-projection e /forecasts; cruza com AR/AP abertos.",
      "Documentos internos ajudam a interpretar premissas (ex.: política de estoque, sazonalidade).",
      "Compare cenários “otimista / base / conservador” quando existirem no servidor.",
    ],
    defaultRetrievalQuery: "projecao liquidez cenarios vencimentos caixa",
  },
};

const COPY_LAY: Partial<Record<TreasuryAiVariant, { title: string; lead: string; defaultRetrievalQuery: string }>> = {
  realized: {
    title: "Assistente de tesouraria",
    lead:
      "Lemos os números reais do seu caixa, mostramos uma leitura objetiva e, quando pedir, criamos a tarefa e acionamos o agente no Paperclip (se o servidor estiver configurado).",
    defaultRetrievalQuery: "politicas despesas fornecedores conciliacao caixa",
  },
  projected: {
    title: "Assistente — liquidez à frente",
    lead:
      "Lemos a projeção que o sistema já calculou (não inventamos números), mostramos um resumo simples e, se quiser, criamos a tarefa para o agente no Paperclip — só funciona se o Paperclip estiver ligado à API.",
    defaultRetrievalQuery: "projecao vencimentos recebiveis pagaveis cenarios",
  },
};

export type TreasuryAiCopilotPanelProps = {
  apiBase: string;
  tenantId: string;
  token: string;
  variant: TreasuryAiVariant;
  onNotify: (message: string) => void;
  audience?: "default" | "lay";
  onTaskCreated?: (taskId: string) => void;
};

export function TreasuryAiCopilotPanel({
  apiBase,
  tenantId,
  token,
  variant,
  onNotify,
  audience = "default",
  onTaskCreated,
}: TreasuryAiCopilotPanelProps) {
  const lay = audience === "lay";
  const cfgBase = COPY[variant];
  const layCopy = lay ? COPY_LAY[variant] : undefined;
  const cfg = {
    ...cfgBase,
    title: layCopy?.title ?? cfgBase.title,
    lead: layCopy?.lead ?? cfgBase.lead,
    defaultRetrievalQuery: layCopy?.defaultRetrievalQuery ?? cfgBase.defaultRetrievalQuery,
  };

  const [retrievalQuery, setRetrievalQuery] = useState(cfg.defaultRetrievalQuery);
  const [retrievalMicroArea, setRetrievalMicroArea] = useState("fluxo_de_caixa");
  const [chunks, setChunks] = useState<RetrievalChunk[]>([]);
  const [recommendedProvider, setRecommendedProvider] = useState<RecommendedProvider | null>(null);
  const [useRecommendedProvider, setUseRecommendedProvider] = useState(true);
  const [lastTaskId, setLastTaskId] = useState("");
  const [lastCorrelationId, setLastCorrelationId] = useState("");

  const [insightLines, setInsightLines] = useState<string[] | null>(null);
  const [insightSnapshot, setInsightSnapshot] = useState<string[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState("");

  const [paperclipAgentOverride, setPaperclipAgentOverride] = useState("");
  const [autoDispatchPaperclip, setAutoDispatchPaperclip] = useState(true);
  const [pipelineBusy, setPipelineBusy] = useState(false);

  const taskType =
    variant === "realized" ? TREASURY_AI_TASK_TYPES.realized : TREASURY_AI_TASK_TYPES.projected;
  const presetKey =
    variant === "realized" ? TREASURY_AI_PLAYBOOK_PRESETS.realized : TREASURY_AI_PLAYBOOK_PRESETS.projected;

  useEffect(() => {
    const s = loadFluxoSession();
    if (s.paperclipAgentId) setPaperclipAgentOverride(s.paperclipAgentId);
  }, []);

  const refreshInsights = useCallback(async () => {
    if (!tenantId || !token) {
      onNotify("Associe uma empresa (tenant) para carregar o caixa.");
      return;
    }
    setInsightsLoading(true);
    setInsightsError("");
    try {
      if (variant === "realized") {
        const [sumRes, txRes] = await Promise.all([
          getFinancialSummary(apiBase, tenantId, token),
          listCashTransactions(apiBase, tenantId, token),
        ]);
        if (!sumRes.ok) {
          setInsightLines(null);
          setInsightSnapshot([]);
          setInsightsError(sumRes.message || "Não foi possível ler o resumo financeiro.");
          onNotify("Falha ao ler resumo do caixa.");
          return;
        }
        if (!txRes.ok) {
          setInsightLines(null);
          setInsightSnapshot([]);
          setInsightsError(txRes.message || "Não foi possível listar lançamentos.");
          onNotify("Falha ao listar movimentos.");
          return;
        }
        const built = buildRealizedCopilotInsights(sumRes.data, txRes.data);
        setInsightLines(built.lines);
        setInsightSnapshot(built.snapshot);
        onNotify("Leitura do caixa atualizada com os dados da API.");
      } else {
        const projRes = await getCashProjection(apiBase, tenantId, token, 30);
        if (!projRes.ok) {
          setInsightLines(null);
          setInsightSnapshot([]);
          setInsightsError(projRes.message || "Não foi possível ler a projeção.");
          onNotify("Falha ao ler projeção.");
          return;
        }
        const built = buildProjectedCopilotInsights(projRes.data);
        setInsightLines(built.lines);
        setInsightSnapshot(built.snapshot);
        onNotify("Leitura da projeção atualizada.");
      }
    } finally {
      setInsightsLoading(false);
    }
  }, [apiBase, tenantId, token, variant, onNotify]);

  useEffect(() => {
    if (!lay || !tenantId || !token) return;
    void refreshInsights();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshInsights inclui onNotify; limitamos a tenant/API/variante
  }, [lay, tenantId, token, variant, apiBase]);

  async function handleLoadRecommendedProvider() {
    if (!tenantId) {
      onNotify("Registre uma empresa na página inicial antes.");
      return;
    }
    const result = await getRecommendedLlmProvider(apiBase, tenantId, token);
    if (!result.ok) {
      setRecommendedProvider(null);
      onNotify("Nenhuma sugestão de modelo agora — o servidor ainda escolhe um padrão automaticamente.");
      return;
    }
    setRecommendedProvider(result.data);
    onNotify(`Sugestão carregada: ${result.data.provider_key} / ${result.data.model}`);
  }

  async function handleRetrieve() {
    if (!tenantId) {
      onNotify("Registre uma empresa na página inicial antes.");
      return;
    }
    const result = await retrieveRagChunks(apiBase, tenantId, token, retrievalQuery, retrievalMicroArea || null);
    if (!result.ok) {
      onNotify("Falha ao buscar trechos nos documentos.");
      return;
    }
    setChunks(result.data);
    onNotify(`Encontramos ${result.data.length} trecho(s) para contexto do copiloto.`);
  }

  async function handleCreateTask(dispatchAfter: boolean): Promise<string | undefined> {
    if (!tenantId) {
      onNotify("Registre uma empresa na página inicial antes.");
      return undefined;
    }
    const payloadExtras: Record<string, unknown> = {
      source: "web-next-treasury-ai",
      variant,
      playbookPresetKey: presetKey,
      note: "Tarefa do copiloto tesouraria — revisar dados do tenant via APIs sugeridas no preset.",
      clientInsightsSnapshot: insightSnapshot,
      ragChunksCount: chunks.length,
    };

    const result = await createAgentTask(apiBase, token, {
      tenant_id: tenantId,
      agent_key: TREASURY_AI_COPILOT_AGENT_KEY,
      task_type: taskType,
      provider_key: useRecommendedProvider ? recommendedProvider?.provider_key ?? null : null,
      model: useRecommendedProvider ? recommendedProvider?.model ?? null : null,
      micro_area: retrievalMicroArea || null,
      retrieval_query: retrievalQuery,
      payload: payloadExtras,
    });
    if (!result.ok) {
      onNotify("Não foi possível preparar a tarefa do copiloto.");
      return undefined;
    }
    const id = result.data.id;
    setLastTaskId(id);
    saveFluxoSession({ lastAgentTaskId: id });
    onTaskCreated?.(id);

    if (!dispatchAfter) {
      onNotify(`Tarefa ${id.slice(0, 8)}… criada. Use “Enviar ao Paperclip” ou Integrações para disparar.`);
      return id;
    }

    const disp = await dispatchAgentTask(apiBase, token, id, {
      paperclipAgentId: paperclipAgentOverride.trim() || undefined,
    });
    if (!disp.ok) {
      setLastCorrelationId("");
      onNotify(
        `Tarefa criada, mas o Paperclip não aceitou o envio (${disp.status}). Confira FLUXO_PAPERCLIP_AGENT_ID no servidor ou o ID opcional abaixo. Integrações: /agentes`,
      );
      return id;
    }
    setLastCorrelationId(disp.data.correlation_id);
    onNotify(
      `Paperclip acionado (HTTP ${disp.data.paperclip_http_status}). Estado da tarefa: ${disp.data.task_status}. Ref.: ${disp.data.correlation_id.slice(0, 8)}…`,
    );
    return id;
  }

  async function handleDispatchExisting() {
    if (!lastTaskId) {
      onNotify("Crie uma tarefa primeiro.");
      return;
    }
    setPipelineBusy(true);
    try {
      const disp = await dispatchAgentTask(apiBase, token, lastTaskId, {
        paperclipAgentId: paperclipAgentOverride.trim() || undefined,
      });
      if (!disp.ok) {
        setLastCorrelationId("");
        onNotify(`Envio ao Paperclip falhou: ${disp.message?.slice(0, 200) || disp.status}`);
        return;
      }
      setLastCorrelationId(disp.data.correlation_id);
      onNotify(
        `Paperclip respondeu HTTP ${disp.data.paperclip_http_status}. Tarefa: ${disp.data.task_status}. Ref.: ${disp.data.correlation_id.slice(0, 8)}…`,
      );
    } finally {
      setPipelineBusy(false);
    }
  }

  async function handlePrimaryLayPipeline() {
    setPipelineBusy(true);
    try {
      await handleCreateTask(autoDispatchPaperclip);
    } finally {
      setPipelineBusy(false);
    }
  }

  function persistPaperclipAgent() {
    saveFluxoSession({ paperclipAgentId: paperclipAgentOverride });
    onNotify("ID do agente Paperclip guardado neste navegador.");
  }

  const technicalFooter = useMemo(
    () => (
      <p className="mt-3 rounded-lg border border-violet-100 bg-violet-50/80 px-3 py-2 text-xs text-violet-950">
        <span className="font-semibold">Agente técnico:</span>{" "}
        <code className="rounded bg-white/80 px-1 font-mono">{TREASURY_AI_COPILOT_AGENT_KEY}</code> ·{" "}
        <span className="font-semibold">Tipo:</span>{" "}
        <code className="rounded bg-white/80 px-1 font-mono">{taskType}</code> ·{" "}
        <span className="font-semibold">Preset:</span>{" "}
        <code className="rounded bg-white/80 px-1 font-mono">{presetKey}</code>
      </p>
    ),
    [taskType, presetKey],
  );

  if (lay) {
    return (
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{cfg.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{cfg.lead}</p>
          <details className="mt-3 rounded-lg border border-violet-100 bg-violet-50/80 px-3 py-2 text-xs text-violet-950">
            <summary className="cursor-pointer font-semibold text-violet-950">Detalhes técnicos (integração)</summary>
            <p className="mt-2 font-mono text-[11px] leading-relaxed">
              agent_key={TREASURY_AI_COPILOT_AGENT_KEY} · task_type={taskType} · preset={presetKey}
            </p>
          </details>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-gradient-to-br from-slate-50 to-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h4 className="text-sm font-bold text-slate-900">Leitura com os seus dados</h4>
              <p className="mt-1 text-xs text-slate-600">
                Valores e totais vêm diretamente da API Fluxo (não são gerados por IA). Atualize após lançar novos
                movimentos.
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => void refreshInsights()} disabled={insightsLoading || !token || !tenantId}>
              {insightsLoading ? "A carregar…" : "Atualizar leitura"}
            </Button>
          </div>
          {insightsError ? (
            <p className="mt-3 text-sm text-red-700">{insightsError.slice(0, 280)}</p>
          ) : null}
          {insightLines?.length ? (
            <ul className="mt-4 list-inside list-disc space-y-2 text-sm leading-relaxed text-slate-800">
              {insightLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : !insightsLoading && !insightsError ? (
            <p className="mt-3 text-sm text-slate-500">Sem dados para mostrar ainda — confirme empresa e API.</p>
          ) : null}
        </div>

        <div>
          <Field
            label="O que procurar nos documentos da empresa?"
            htmlFor={`treasury-rag-${variant}`}
            hint="Ex.: nome de fornecedor, política de despesas, horário de fecho — usado na busca nos ficheiros indexados."
          >
            <Input
              id={`treasury-rag-${variant}`}
              value={retrievalQuery}
              onChange={(e) => setRetrievalQuery(e.target.value)}
              placeholder="palavras-chave em português"
            />
          </Field>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => void handleRetrieve()} disabled={!token || !tenantId}>
            Buscar nos documentos
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleLoadRecommendedProvider()}
            disabled={!token || !tenantId}
          >
            Sugestão de modelo (LLM)
          </Button>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-800">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            checked={autoDispatchPaperclip}
            onChange={(e) => setAutoDispatchPaperclip(e.target.checked)}
          />
          Depois de criar a tarefa, <strong>enviar de imediato ao Paperclip</strong> (wakeup do agente)
        </label>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => void handlePrimaryLayPipeline()}
            disabled={!token || !tenantId || pipelineBusy}
          >
            {pipelineBusy
              ? "A processar…"
              : autoDispatchPaperclip
                ? "Criar tarefa e acionar Paperclip"
                : "Criar tarefa"}
          </Button>
          {lastTaskId ? (
            <Button type="button" variant="outline" onClick={() => void handleDispatchExisting()} disabled={pipelineBusy}>
              Reenviar ao Paperclip
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-slate-500">
          O servidor Fluxo usa <code className="rounded bg-slate-100 px-1">FLUXO_PAPERCLIP_AGENT_ID</code> quando não
          indicar outro ID. O Paperclip tem de estar a correr e acessível a partir da API.
        </p>

        {lastTaskId ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-sm text-slate-700">
            <span className="font-semibold text-slate-900">Última tarefa:</span>{" "}
            <span className="font-mono text-xs">{lastTaskId.slice(0, 8)}…</span>
            {lastCorrelationId ? (
              <span className="ml-2 text-xs text-slate-600">· Ref. {lastCorrelationId.slice(0, 8)}…</span>
            ) : null}
            <div className="mt-2">
              <Link
                href={`/agentes?task=${encodeURIComponent(lastTaskId)}`}
                className="font-semibold text-brand-700 underline-offset-2 hover:underline"
              >
                Abrir página Integrações
              </Link>
            </div>
          </div>
        ) : null}

        <CollapsibleSection
          title="Opções avançadas"
          subtitle="Micro-área nos documentos, ID do agente Paperclip e modelo sugerido."
          defaultOpen={false}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Micro-área (filtro documental)" htmlFor={`treasury-micro-${variant}`}>
              <Input
                id={`treasury-micro-${variant}`}
                value={retrievalMicroArea}
                onChange={(e) => setRetrievalMicroArea(e.target.value)}
                placeholder="fluxo_de_caixa"
              />
            </Field>
            <Field label="ID do agente no Paperclip (opcional)" htmlFor="pc-agent-override">
              <Input
                id="pc-agent-override"
                value={paperclipAgentOverride}
                onChange={(e) => setPaperclipAgentOverride(e.target.value)}
                placeholder="UUID do agente — se vazio, usa o servidor"
              />
            </Field>
          </div>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={persistPaperclipAgent}>
            Guardar ID no navegador
          </Button>
          <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              checked={useRecommendedProvider}
              onChange={(e) => setUseRecommendedProvider(e.target.checked)}
            />
            Fixar modelo sugerido na tarefa
          </label>
          <p className="mt-2 text-sm text-slate-600">
            Modelo:{" "}
            {recommendedProvider
              ? `${recommendedProvider.provider_key} / ${recommendedProvider.model}`
              : "opcional — carregue “Sugestão de modelo”"}
          </p>
        </CollapsibleSection>

        <div className="border-t border-slate-100 pt-6">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Trechos dos documentos</h4>
          <RetrievedChunksList chunks={chunks} />
        </div>
      </div>
    );
  }

  /* ——— Modo técnico (default) ——— */
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-bold text-slate-900">{cfg.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{cfg.lead}</p>
        <ul className="mt-3 list-inside list-disc space-y-1.5 text-sm text-slate-700">
          {cfgBase.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        {technicalFooter}
      </div>

      <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-slate-800">Pré-visualização dos dados (API)</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void refreshInsights()} disabled={insightsLoading || !token || !tenantId}>
            {insightsLoading ? "A carregar…" : "Atualizar leitura do caixa/projeção"}
          </Button>
        </div>
        {insightsError ? <p className="mt-2 text-sm text-red-700">{insightsError.slice(0, 220)}</p> : null}
        {insightLines?.length ? (
          <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-slate-700">
            {insightLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Foco na busca documental"
          htmlFor={`treasury-rag-${variant}`}
          hint="Ajuste para políticas internas, fornecedores-chave ou sazonalidade."
        >
          <Input
            id={`treasury-rag-${variant}`}
            value={retrievalQuery}
            onChange={(e) => setRetrievalQuery(e.target.value)}
          />
        </Field>
        <Field label="Micro-área (opcional)" htmlFor={`treasury-micro-${variant}`} hint="Filtro fino nos documentos indexados.">
          <Input
            id={`treasury-micro-${variant}`}
            value={retrievalMicroArea}
            onChange={(e) => setRetrievalMicroArea(e.target.value)}
            placeholder="fluxo_de_caixa"
          />
        </Field>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void handleLoadRecommendedProvider()} disabled={!token || !tenantId}>
          Sugestão de modelo
        </Button>
        <Button type="button" variant="secondary" onClick={() => void handleRetrieve()} disabled={!token || !tenantId}>
          Buscar nos documentos
        </Button>
        <Button
          type="button"
          onClick={() => {
            setPipelineBusy(true);
            void handleCreateTask(false).finally(() => setPipelineBusy(false));
          }}
          disabled={!token || !tenantId || pipelineBusy}
        >
          Preparar tarefa do copiloto
        </Button>
        <Button type="button" variant="secondary" onClick={() => void handleDispatchExisting()} disabled={!token || !lastTaskId || pipelineBusy}>
          Enviar ao Paperclip
        </Button>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          checked={useRecommendedProvider}
          onChange={(e) => setUseRecommendedProvider(e.target.checked)}
        />
        Usar sugestão automática de modelo ao preparar a tarefa
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="ID agente Paperclip (opcional)" htmlFor="pc-agent-tech">
          <Input
            id="pc-agent-tech"
            value={paperclipAgentOverride}
            onChange={(e) => setPaperclipAgentOverride(e.target.value)}
            placeholder="UUID — default FLUXO_PAPERCLIP_AGENT_ID"
          />
        </Field>
        <p className="flex items-end text-sm text-slate-600">
          <button type="button" className="font-semibold text-brand-700 underline-offset-2 hover:underline" onClick={persistPaperclipAgent}>
            Guardar ID no navegador
          </button>
        </p>
      </div>

      <p className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-sm text-slate-700">
        <span className="font-semibold text-slate-900">Modelo sugerido:</span>{" "}
        {recommendedProvider
          ? `${recommendedProvider.provider_key} / ${recommendedProvider.model}`
          : "opcional — carregue se quiser fixar provedor"}
      </p>

      {lastTaskId ? (
        <p className="text-sm text-slate-600">
          <span className="font-semibold text-slate-800">Última tarefa:</span>{" "}
          <code className="rounded bg-slate-100 px-1 font-mono text-xs">{lastTaskId}</code>{" "}
          <Link
            href={`/agentes?task=${encodeURIComponent(lastTaskId)}`}
            className="font-semibold text-brand-700 underline-offset-2 hover:underline"
          >
            Abrir integrações com esta tarefa
          </Link>
          {lastCorrelationId ? (
            <span className="mt-1 block text-xs text-slate-500">Correlation: {lastCorrelationId}</span>
          ) : null}
        </p>
      ) : null}

      <div className="border-t border-slate-100 pt-6">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Trechos para conferência</h4>
        <RetrievedChunksList chunks={chunks} />
      </div>
    </div>
  );
}

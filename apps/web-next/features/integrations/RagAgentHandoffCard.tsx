"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { createAgentTask, getRecommendedLlmProvider, type RecommendedProvider } from "../../lib/domain/agents";
import { retrieveRagChunks, type RetrievalChunk } from "../../lib/domain/rag";
import { saveFluxoSession } from "../../lib/session";

export type RagAgentHandoffCardProps = {
  apiBase: string;
  tenantId: string;
  token: string;
  retrievalQuery: string;
  retrievalMicroArea: string;
  onQueryChange: (value: string) => void;
  onMicroAreaChange: (value: string) => void;
  onNotify: (message: string) => void;
  onRetrievedChunksChange: (chunks: RetrievalChunk[]) => void;
};

/**
 * Composição M5 + M6 para a home: retrieval + provider + task.
 */
export function RagAgentHandoffCard({
  apiBase,
  tenantId,
  token,
  retrievalQuery,
  retrievalMicroArea,
  onQueryChange,
  onMicroAreaChange,
  onNotify,
  onRetrievedChunksChange,
}: RagAgentHandoffCardProps) {
  const [recommendedProvider, setRecommendedProvider] = useState<RecommendedProvider | null>(null);
  const [useRecommendedProvider, setUseRecommendedProvider] = useState(true);
  const [lastAgentTaskId, setLastAgentTaskId] = useState("");

  async function handleLoadRecommendedProvider() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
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

  async function handleRetrieveContext() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await retrieveRagChunks(
      apiBase,
      tenantId,
      token,
      retrievalQuery,
      retrievalMicroArea || null,
    );
    if (!result.ok) {
      onNotify("Falha no retrieval de contexto.");
      return;
    }
    onRetrievedChunksChange(result.data);
    onNotify(`Encontramos ${result.data.length} trecho(s) nos documentos.`);
  }

  async function handleCreateAgentTask() {
    if (!tenantId) {
      onNotify("Crie um tenant antes.");
      return;
    }
    const result = await createAgentTask(apiBase, token, {
      tenant_id: tenantId,
      agent_key: "cashflow-receivables-specialist",
      task_type: "receivables_reconciliation",
      provider_key: useRecommendedProvider ? recommendedProvider?.provider_key ?? null : null,
      model: useRecommendedProvider ? recommendedProvider?.model ?? null : null,
      micro_area: retrievalMicroArea || null,
      retrieval_query: retrievalQuery,
      payload: {
        source: "web-next",
        domain: "cashflow",
        note: "Tarefa criada pela UI para handoff Paperclip",
      },
    });
    if (!result.ok) {
      onNotify("Não foi possível preparar a tarefa de automação.");
      return;
    }
    setLastAgentTaskId(result.data.id);
    saveFluxoSession({ lastAgentTaskId: result.data.id });
    onNotify(`Tarefa preparada: ${result.data.id} — em “Assistente e integrações” você conecta à automação externa.`);
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Pergunte em linguagem natural o que quer encontrar nos documentos da empresa. O assistente reúne trechos relevantes para você
        conferir antes de qualquer automação.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="O que você quer saber?"
          htmlFor="rag-query"
          hint="Ex.: contas a receber, fornecedor X, política de desconto…"
        >
          <Input id="rag-query" value={retrievalQuery} onChange={(e) => onQueryChange(e.target.value)} placeholder="Ex.: financeiro" />
        </Field>
        <Field label="Área do negócio (opcional)" htmlFor="rag-micro" hint="Refina a busca se sua equipe usar áreas internas.">
          <Input
            id="rag-micro"
            value={retrievalMicroArea}
            onChange={(e) => onMicroAreaChange(e.target.value)}
            placeholder="Opcional"
          />
        </Field>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={handleLoadRecommendedProvider} disabled={!token || !tenantId}>
          Sugestão de modelo (avançado)
        </Button>
        <Button type="button" variant="secondary" onClick={handleRetrieveContext} disabled={!token || !tenantId}>
          Buscar nos documentos
        </Button>
        <Button type="button" onClick={handleCreateAgentTask} disabled={!token || !tenantId}>
          Preparar tarefa para automação
        </Button>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          checked={useRecommendedProvider}
          onChange={(e) => setUseRecommendedProvider(e.target.checked)}
        />
        Usar a sugestão automática de modelo ao preparar a tarefa
      </label>

      <p className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2 text-sm text-slate-700">
        <span className="font-semibold text-slate-900">Modelo sugerido pelo sistema:</span>{" "}
        {recommendedProvider
          ? `${recommendedProvider.provider_key} / ${recommendedProvider.model}`
          : "ainda não carregado — use o botão acima se precisar"}
      </p>

      {lastAgentTaskId ? (
        <p className="text-sm text-slate-600">
          <span className="font-semibold text-slate-800">Última tarefa preparada:</span>{" "}
          <code className="rounded bg-slate-100 px-1 font-mono text-xs">{lastAgentTaskId}</code>{" "}
          <Link href="/agentes" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
            Abrir integrações técnicas
          </Link>
        </p>
      ) : null}
    </div>
  );
}

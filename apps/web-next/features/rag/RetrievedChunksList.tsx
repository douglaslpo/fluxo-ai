"use client";

import { EmptyState } from "../../components/ui/empty-state";
import type { RetrievalChunk } from "../../lib/domain/rag";

export function RetrievedChunksList({ chunks }: { chunks: RetrievalChunk[] }) {
  if (chunks.length === 0) {
    return (
      <EmptyState
        title="Nenhum trecho encontrado ainda"
        description="Use “Buscar nos documentos” no assistente acima. Os textos aparecem aqui para você validar antes de decidir."
      />
    );
  }

  return (
    <ul className="space-y-3">
      {chunks.map((chunk) => (
        <li
          key={chunk.chunk_id}
          className="rounded-lg border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-700"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            [{chunk.micro_area || "n/a"}] {chunk.file_name} #{chunk.chunk_index}
          </p>
          <p className="mt-2 leading-relaxed text-slate-800">{chunk.content}</p>
        </li>
      ))}
    </ul>
  );
}

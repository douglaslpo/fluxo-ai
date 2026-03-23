/** Contratos RAG / retrieval (módulo M5). */

export type RetrievalChunk = {
  chunk_id: string;
  document_id: string;
  file_name: string;
  micro_area: string;
  chunk_index: number;
  content: string;
};

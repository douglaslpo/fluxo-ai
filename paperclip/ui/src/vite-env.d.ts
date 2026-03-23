/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FLUXO_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

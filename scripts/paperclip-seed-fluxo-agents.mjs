#!/usr/bin/env node
/**
 * Cria agentes no Paperclip (local_trusted) com adapter Cursor CLI.
 *
 * Requisitos:
 * - Paperclip a correr (ex.: http://127.0.0.1:3100), modo local_trusted
 * - Cursor CLI `agent` no PATH; CURSOR_API_KEY ou `agent login` (teste na UI: "test now")
 *
 * Uso (na raiz do repo Apresentar):
 *   node scripts/paperclip-seed-fluxo-agents.mjs
 *   set PAPERCLIP_API_BASE=http://127.0.0.1:3100
 *   set FLUXO_COMPANY_PREFIX=VUR
 *   set WORKSPACE_ROOT=C:\Users\...\Apresentar
 *
 * Não envia Authorization — em local_trusted o actor é board implícito.
 */

import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");

const API_BASE = (process.env.PAPERCLIP_API_BASE || "http://127.0.0.1:3100").replace(/\/$/, "");
const WORKSPACE_ROOT = resolve(process.env.WORKSPACE_ROOT || REPO_ROOT);
const COMPANY_PREFIX = (process.env.FLUXO_COMPANY_PREFIX || "").trim().toUpperCase();
const MANIFEST_PATH = resolve(
  process.env.FLUXO_AGENT_MANIFEST || join(REPO_ROOT, "docs/operations/fluxo-paperclip-agentes-cursor-seed.json"),
);

async function fetchJson(path, options = {}) {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg = data?.error || data?.message || text || res.statusText;
    throw new Error(`${options.method || "GET"} ${url} → ${res.status}: ${msg}`);
  }
  return data;
}

function buildBody(def) {
  const instructionsFile = def.instructionsFile;
  const fullInstructions = join(WORKSPACE_ROOT, instructionsFile);
  if (!existsSync(fullInstructions)) {
    console.warn(`[warn] Ficheiro de instruções em falta (criação pode falhar na UI): ${fullInstructions}`);
  }

  return {
    name: def.name,
    role: def.role,
    title: def.title ?? null,
    icon: def.icon ?? null,
    capabilities: def.capabilities ?? null,
    adapterType: "cursor",
    adapterConfig: {
      cwd: WORKSPACE_ROOT,
      model: "auto",
      instructionsFilePath: instructionsFile.replace(/\\/g, "/"),
    },
    metadata: def.metadata ?? null,
    budgetMonthlyCents: 0,
  };
}

async function main() {
  console.log(`API: ${API_BASE}`);
  console.log(`Workspace (cwd Cursor CLI): ${WORKSPACE_ROOT}`);
  console.log(`Manifest: ${MANIFEST_PATH}`);

  const raw = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const definitions = raw.agents;
  if (!Array.isArray(definitions) || definitions.length === 0) {
    throw new Error("Manifest sem array 'agents'");
  }

  const companies = await fetchJson("/api/companies");
  if (!Array.isArray(companies) || companies.length === 0) {
    throw new Error("Nenhuma empresa encontrada. Crie a empresa no onboarding do Paperclip primeiro.");
  }

  let company;
  if (COMPANY_PREFIX) {
    company = companies.find((c) => String(c.issuePrefix || "").toUpperCase() === COMPANY_PREFIX);
    if (!company) {
      console.error("Empresas disponíveis:", companies.map((c) => `${c.name} (${c.issuePrefix})`).join(", "));
      throw new Error(`Nenhuma empresa com issuePrefix="${COMPANY_PREFIX}". Ajuste FLUXO_COMPANY_PREFIX.`);
    }
  } else {
    company = companies[0];
    console.log(`[info] FLUXO_COMPANY_PREFIX não definido — a usar primeira empresa: ${company.name} (${company.issuePrefix})`);
  }

  const companyId = company.id;
  const existing = await fetchJson(`/api/companies/${companyId}/agents`);
  const existingKeys = new Set(
    existing.map((a) => (a.metadata && a.metadata.fluxoAgentKey) || "").filter(Boolean),
  );
  const existingNames = new Set(existing.map((a) => a.name));

  let created = 0;
  let skipped = 0;

  for (const def of definitions) {
    const key = def.metadata?.fluxoAgentKey;
    if (key && existingKeys.has(key)) {
      console.log(`[skip] Já existe agente com fluxoAgentKey=${key}`);
      skipped++;
      continue;
    }
    if (existingNames.has(def.name)) {
      console.log(`[skip] Já existe agente com nome="${def.name}"`);
      skipped++;
      continue;
    }

    const body = buildBody(def);
    const agent = await fetchJson(`/api/companies/${companyId}/agents`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    console.log(`[ok] Criado: ${agent.name} (${agent.id}) adapter=${agent.adapterType}`);
    if (def.metadata?.fluxoAgentKey) existingKeys.add(def.metadata.fluxoAgentKey);
    existingNames.add(def.name);
    created++;
  }

  console.log(`\nResumo: ${created} criados, ${skipped} ignorados. Empresa: ${company.name} [${company.issuePrefix}]`);
  console.log("Na UI: Agent → Cursor CLI → configure CURSOR_API_KEY ou agent login → “test now”.");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

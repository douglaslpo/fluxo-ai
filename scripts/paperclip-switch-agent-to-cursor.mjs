#!/usr/bin/env node
/**
 * Altera um agente Paperclip para o adapter **cursor** (Cursor CLI `agent`), com `cwd` no monorepo Fluxo.
 * Útil quando o CEO/Criador foi criado com `gemini_local` e o `npx` usa Node antigo (erro regex /v).
 *
 * Uso (na raiz do repo, Paperclip em local_trusted):
 *   node scripts/paperclip-switch-agent-to-cursor.mjs "Criador"
 *   node scripts/paperclip-switch-agent-to-cursor.mjs --id b1341adc-1229-4e5b-bc4f-74002c2a3e9f
 *
 * Variáveis: PAPERCLIP_API_BASE, WORKSPACE_ROOT, FLUXO_COMPANY_PREFIX (opcional)
 */

import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");

const API_BASE = (process.env.PAPERCLIP_API_BASE || "http://127.0.0.1:3100").replace(/\/$/, "");
const WORKSPACE_ROOT = resolve(process.env.WORKSPACE_ROOT || REPO_ROOT);
const COMPANY_PREFIX = (process.env.FLUXO_COMPANY_PREFIX || "").trim().toUpperCase();

function parseArgs(argv) {
  let id = null;
  let name = process.env.PAPERCLIP_AGENT_NAME || null;
  const rest = [];
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--id" && argv[i + 1]) {
      id = argv[++i];
      continue;
    }
    rest.push(argv[i]);
  }
  if (!name && rest.length > 0 && !rest[0].startsWith("-")) {
    name = rest[0];
  }
  return { id, name: name || "Criador" };
}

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

async function main() {
  const { id: idArg, name: nameArg } = parseArgs(process.argv);
  console.log(`API: ${API_BASE}`);
  console.log(`Workspace cwd (adapter): ${WORKSPACE_ROOT}`);

  const companies = await fetchJson("/api/companies");
  if (!Array.isArray(companies) || companies.length === 0) {
    throw new Error("Nenhuma empresa encontrada.");
  }

  let company;
  if (COMPANY_PREFIX) {
    company = companies.find((c) => String(c.issuePrefix || "").toUpperCase() === COMPANY_PREFIX);
    if (!company) {
      throw new Error(`Empresa com issuePrefix="${COMPANY_PREFIX}" não encontrada.`);
    }
  } else {
    company = companies[0];
    console.log(`[info] Empresa: ${company.name} (${company.issuePrefix})`);
  }

  const companyId = company.id;
  let agent;

  if (idArg) {
    agent = await fetchJson(`/api/agents/${idArg}`);
    if (agent.companyId !== companyId) {
      throw new Error(`Agente ${idArg} não pertence à empresa selecionada.`);
    }
  } else {
    const agents = await fetchJson(`/api/companies/${companyId}/agents`);
    if (!Array.isArray(agents)) {
      throw new Error("Resposta inválida de /agents");
    }
    agent = agents.find((a) => a.name === nameArg);
    if (!agent) {
      console.error(
        "Agentes disponíveis:",
        agents.map((a) => `${a.name} (${a.id})`).join(", "),
      );
      throw new Error(`Agente com nome "${nameArg}" não encontrado.`);
    }
  }

  const prev = agent.adapterType;
  const prevCfg = agent.adapterConfig && typeof agent.adapterConfig === "object" ? { ...agent.adapterConfig } : {};

  const adapterConfig = {
    ...prevCfg,
    cwd: WORKSPACE_ROOT,
    model: "auto",
  };
  delete adapterConfig.command;

  const updated = await fetchJson(`/api/agents/${agent.id}`, {
    method: "PATCH",
    body: JSON.stringify({
      adapterType: "cursor",
      adapterConfig,
    }),
  });

  console.log(`[ok] ${updated.name} (${updated.id}): adapter ${prev} → ${updated.adapterType}`);
  console.log("Garanta `agent login` no mesmo utilizador que corre o Paperclip e teste o agente na UI.");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

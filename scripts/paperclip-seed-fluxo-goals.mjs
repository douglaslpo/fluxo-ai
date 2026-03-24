#!/usr/bin/env node
/**
 * Cria **objetivos (goals)** no Paperclip para a aplicação Fluxo AI, com hierarquia opcional (parentKey).
 *
 * Pré-requisitos: Paperclip em local_trusted; empresa criada. Agentes opcionais (ownerFluxoAgentKey) devem existir
 * se definidos — caso contrário o objetivo é criado sem owner.
 *
 * Uso (raiz do repo):
 *   node scripts/paperclip-seed-fluxo-goals.mjs
 *
 * Variáveis: PAPERCLIP_API_BASE, FLUXO_COMPANY_PREFIX, FLUXO_GOALS_MANIFEST
 */

import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");

const API_BASE = (process.env.PAPERCLIP_API_BASE || "http://127.0.0.1:3100").replace(/\/$/, "");
const COMPANY_PREFIX = (process.env.FLUXO_COMPANY_PREFIX || "").trim().toUpperCase();
const MANIFEST_PATH = resolve(
  process.env.FLUXO_GOALS_MANIFEST || join(REPO_ROOT, "docs/operations/fluxo-paperclip-goals-seed.json"),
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

function stripManifestFields(def) {
  const { key, parentKey, ownerFluxoAgentKey, ...rest } = def;
  return rest;
}

async function main() {
  console.log(`API: ${API_BASE}`);
  console.log(`Manifest: ${MANIFEST_PATH}`);

  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(`Manifest em falta: ${MANIFEST_PATH}`);
  }

  const raw = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const definitions = Array.isArray(raw.goals) ? raw.goals : [];
  if (definitions.length === 0) {
    throw new Error("Manifest sem array 'goals'");
  }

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

  const agents = await fetchJson(`/api/companies/${companyId}/agents`);
  const agentIdByKey = new Map();
  if (Array.isArray(agents)) {
    for (const a of agents) {
      const k = a.metadata?.fluxoAgentKey;
      if (typeof k === "string" && k.trim()) {
        agentIdByKey.set(k.trim(), a.id);
      }
    }
  }

  const existingGoals = await fetchJson(`/api/companies/${companyId}/goals`);
  const existingTitles = new Set(
    (Array.isArray(existingGoals) ? existingGoals : []).map((g) => g.title),
  );

  const roots = definitions.filter((d) => !d.parentKey);
  const children = definitions.filter((d) => d.parentKey);

  const idByKey = new Map();
  let created = 0;
  let skipped = 0;

  async function createOne(def) {
    const title = def.title;
    if (existingTitles.has(title)) {
      const existing = existingGoals.find((g) => g.title === title);
      if (existing && def.key) {
        idByKey.set(def.key, existing.id);
      }
      console.log(`[skip] Objetivo já existe: ${title}`);
      skipped++;
      return;
    }

    const ownerKey = def.ownerFluxoAgentKey;
    const ownerAgentId =
      typeof ownerKey === "string" && ownerKey.trim()
        ? agentIdByKey.get(ownerKey.trim()) ?? null
        : null;
    if (typeof ownerKey === "string" && ownerKey.trim() && !ownerAgentId) {
      console.warn(`[warn] Agente fluxoAgentKey="${ownerKey}" não encontrado — objetivo sem owner.`);
    }

    const body = stripManifestFields({
      ...def,
      ownerAgentId: ownerAgentId ?? undefined,
    });
    if (body.ownerAgentId == null) {
      delete body.ownerAgentId;
    }

    const goal = await fetchJson(`/api/companies/${companyId}/goals`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (def.key) {
      idByKey.set(def.key, goal.id);
    }
    existingTitles.add(title);
    console.log(`[ok] Objetivo: ${title}${def.key ? ` (${def.key})` : ""}`);
    created++;
  }

  for (const def of roots) {
    await createOne(def);
  }

  for (const def of children) {
    const parentId = idByKey.get(def.parentKey);
    if (!parentId) {
      const pTitle = definitions.find((x) => x.key === def.parentKey)?.title ?? def.parentKey;
      console.warn(
        `[warn] parentKey "${def.parentKey}" sem id — criar primeiro o pai ou reexecutar após criar «${pTitle}». Objetivo omitido: ${def.title}`,
      );
      skipped++;
      continue;
    }
    if (existingTitles.has(def.title)) {
      const existing = (await fetchJson(`/api/companies/${companyId}/goals`)).find(
        (g) => g.title === def.title,
      );
      if (existing && def.key) {
        idByKey.set(def.key, existing.id);
      }
      console.log(`[skip] Objetivo já existe: ${def.title}`);
      skipped++;
      continue;
    }

    const ownerKey = def.ownerFluxoAgentKey;
    const ownerAgentId =
      typeof ownerKey === "string" && ownerKey.trim()
        ? agentIdByKey.get(ownerKey.trim()) ?? null
        : null;
    if (typeof ownerKey === "string" && ownerKey.trim() && !ownerAgentId) {
      console.warn(`[warn] Agente fluxoAgentKey="${ownerKey}" não encontrado — objetivo sem owner.`);
    }

    const body = stripManifestFields({
      ...def,
      parentId,
      ownerAgentId: ownerAgentId ?? undefined,
    });
    if (body.ownerAgentId == null) {
      delete body.ownerAgentId;
    }

    const goal = await fetchJson(`/api/companies/${companyId}/goals`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (def.key) {
      idByKey.set(def.key, goal.id);
    }
    existingTitles.add(def.title);
    console.log(`[ok] Objetivo: ${def.title} (pai: ${def.parentKey})`);
    created++;
  }

  console.log(`\nResumo: ${created} criado(s), ${skipped} ignorado(s) ou omitido(s).`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Cria **tickets (issues)** no Paperclip para o projeto Fluxo AI, com ligação opcional a **goals** e agentes (`fluxoAgentKey`).
 *
 * Pré-requisitos: Paperclip local_trusted; projeto «Fluxo AI» e goals do seed Fluxo (recomendado); agentes do seed.
 *
 * Uso:
 *   node scripts/paperclip-seed-fluxo-issues.mjs
 *
 * Variáveis: PAPERCLIP_API_BASE, FLUXO_COMPANY_PREFIX, FLUXO_ISSUES_MANIFEST
 */

import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");

const API_BASE = (process.env.PAPERCLIP_API_BASE || "http://127.0.0.1:3100").replace(/\/$/, "");
const COMPANY_PREFIX = (process.env.FLUXO_COMPANY_PREFIX || "").trim().toUpperCase();
const MANIFEST_PATH = resolve(
  process.env.FLUXO_ISSUES_MANIFEST || join(REPO_ROOT, "docs/operations/fluxo-paperclip-issues-seed.json"),
);
const GOALS_MANIFEST_PATH = resolve(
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

function loadGoalKeyToTitle() {
  if (!existsSync(GOALS_MANIFEST_PATH)) {
    return new Map();
  }
  const raw = JSON.parse(readFileSync(GOALS_MANIFEST_PATH, "utf8"));
  const goals = Array.isArray(raw.goals) ? raw.goals : [];
  const map = new Map();
  for (const g of goals) {
    if (typeof g.key === "string" && typeof g.title === "string") {
      map.set(g.key.trim(), g.title.trim());
    }
  }
  return map;
}

async function main() {
  console.log(`API: ${API_BASE}`);
  console.log(`Manifest: ${MANIFEST_PATH}`);

  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(`Manifest em falta: ${MANIFEST_PATH}`);
  }

  const raw = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const definitions = Array.isArray(raw.issues) ? raw.issues : [];
  if (definitions.length === 0) {
    throw new Error("Manifest sem array 'issues'");
  }

  const projectName =
    typeof raw.projectName === "string" && raw.projectName.trim().length > 0 ? raw.projectName.trim() : "Fluxo AI";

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

  const goalKeyToTitle = loadGoalKeyToTitle();
  const goalsApi = await fetchJson(`/api/companies/${companyId}/goals`);
  const goalIdByKey = new Map();
  if (Array.isArray(goalsApi)) {
    const titleToId = new Map(goalsApi.map((g) => [g.title, g.id]));
    for (const [key, title] of goalKeyToTitle) {
      const id = titleToId.get(title);
      if (id) {
        goalIdByKey.set(key, id);
      }
    }
  }

  const projects = await fetchJson(`/api/companies/${companyId}/projects`);
  let projectId = null;
  if (Array.isArray(projects)) {
    const p = projects.find((x) => x.name === projectName && !x.archivedAt);
    projectId = p?.id ?? null;
  }
  if (!projectId) {
    console.warn(`[warn] Projeto "${projectName}" não encontrado — tickets sem projectId. Corra o seed de projeto/rotinas.`);
  }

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

  const existingIssues = await fetchJson(`/api/companies/${companyId}/issues`);
  const existingTitles = new Set(
    (Array.isArray(existingIssues) ? existingIssues : []).map((i) => i.title),
  );

  let created = 0;
  let skipped = 0;

  for (const def of definitions) {
    const title = def.title;
    if (!title || existingTitles.has(title)) {
      console.log(`[skip] Já existe: ${title || "(sem título)"}`);
      skipped++;
      continue;
    }

    const assigneeKey = def.assigneeFluxoAgentKey;
    const assigneeAgentId =
      typeof assigneeKey === "string" && assigneeKey.trim()
        ? agentIdByKey.get(assigneeKey.trim()) ?? null
        : null;
    if (typeof assigneeKey === "string" && assigneeKey.trim() && !assigneeAgentId) {
      console.warn(`[warn] Agente "${assigneeKey}" não encontrado — ticket sem assignee.`);
    }

    const goalKey = def.goalKey;
    let goalId = null;
    if (typeof goalKey === "string" && goalKey.trim()) {
      goalId = goalIdByKey.get(goalKey.trim()) ?? null;
      if (!goalId) {
        console.warn(`[warn] Goal "${goalKey}" não encontrado no Paperclip — ticket sem goalId.`);
      }
    }

    const body = {
      title,
      description: def.description ?? null,
      status: def.status ?? "backlog",
      priority: def.priority ?? "medium",
      ...(projectId ? { projectId } : {}),
      ...(goalId ? { goalId } : {}),
      ...(assigneeAgentId ? { assigneeAgentId } : {}),
    };

    const issue = await fetchJson(`/api/companies/${companyId}/issues`, {
      method: "POST",
      body: JSON.stringify(body),
    });

    existingTitles.add(title);
    console.log(`[ok] ${issue.identifier ?? "?"} — ${title}`);
    created++;
  }

  console.log(`\nResumo: ${created} ticket(s) criado(s), ${skipped} ignorado(s).`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

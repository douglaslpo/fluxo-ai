#!/usr/bin/env node
/**
 * Cria o **projeto** «Fluxo AI» no Paperclip (workspace = monorepo local) e **rotinas** com gatilhos
 * (cron + API manual), atribuídas a agentes identificados por `metadata.fluxoAgentKey`.
 *
 * Pré-requisitos:
 * - Paperclip em local_trusted (ex.: pnpm dev em paperclip/server)
 * - Agentes criados com `scripts/paperclip-seed-fluxo-agents.mjs` (mesma empresa)
 *
 * Uso (raiz do repo):
 *   node scripts/paperclip-seed-fluxo-project-routines.mjs
 *
 * Variáveis:
 *   PAPERCLIP_API_BASE, FLUXO_COMPANY_PREFIX, WORKSPACE_ROOT
 *   FLUXO_PROJECT_ROUTINES_MANIFEST — caminho ao JSON (default: docs/operations/fluxo-paperclip-project-routines-seed.json)
 * Rotinas podem incluir `goalKey` (alinhado a fluxo-paperclip-goals-seed.json); corra o seed de goals antes.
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
  process.env.FLUXO_PROJECT_ROUTINES_MANIFEST ||
    join(REPO_ROOT, "docs/operations/fluxo-paperclip-project-routines-seed.json"),
);
const GOALS_MANIFEST_PATH = resolve(
  process.env.FLUXO_GOALS_MANIFEST || join(REPO_ROOT, "docs/operations/fluxo-paperclip-goals-seed.json"),
);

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

function injectWorkspaceRoot(projectPayload) {
  const w = projectPayload.workspace;
  if (!w || typeof w !== "object") return projectPayload;
  const cwd = typeof w.cwd === "string" && w.cwd.includes("__WORKSPACE_ROOT__") ? WORKSPACE_ROOT : w.cwd;
  return {
    ...projectPayload,
    workspace: { ...w, cwd },
  };
}

async function main() {
  console.log(`API: ${API_BASE}`);
  console.log(`Workspace (cwd): ${WORKSPACE_ROOT}`);
  console.log(`Manifest: ${MANIFEST_PATH}`);

  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(`Manifest em falta: ${MANIFEST_PATH}`);
  }

  const raw = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const projectDef = raw.project;
  const routineDefs = Array.isArray(raw.routines) ? raw.routines : [];
  if (!projectDef?.name) {
    throw new Error("Manifest: falta project.name");
  }

  const companies = await fetchJson("/api/companies");
  if (!Array.isArray(companies) || companies.length === 0) {
    throw new Error("Nenhuma empresa encontrada. Conclua o onboarding do Paperclip primeiro.");
  }

  let company;
  if (COMPANY_PREFIX) {
    company = companies.find((c) => String(c.issuePrefix || "").toUpperCase() === COMPANY_PREFIX);
    if (!company) {
      console.error("Empresas:", companies.map((c) => `${c.name} (${c.issuePrefix})`).join(", "));
      throw new Error(`Nenhuma empresa com issuePrefix="${COMPANY_PREFIX}".`);
    }
  } else {
    company = companies[0];
    console.log(`[info] FLUXO_COMPANY_PREFIX não definido — usando: ${company.name} (${company.issuePrefix})`);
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

  const agents = await fetchJson(`/api/companies/${companyId}/agents`);
  const byKey = new Map();
  for (const a of agents) {
    const k = a.metadata?.fluxoAgentKey;
    if (typeof k === "string" && k.trim()) {
      byKey.set(k.trim(), a.id);
    }
  }

  const projects = await fetchJson(`/api/companies/${companyId}/projects`);
  let project = Array.isArray(projects)
    ? projects.find((p) => p.name === projectDef.name && !p.archivedAt)
    : null;

  if (!project) {
    const body = injectWorkspaceRoot({ ...projectDef });
    project = await fetchJson(`/api/companies/${companyId}/projects`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    console.log(`[ok] Projeto criado: ${project.name} (${project.id})`);
  } else {
    console.log(`[skip] Projeto já existe: ${project.name} (${project.id})`);
  }

  const projectId = project.id;

  const existingRoutines = await fetchJson(`/api/companies/${companyId}/routines`);
  const titlesInProject = new Set(
    (Array.isArray(existingRoutines) ? existingRoutines : [])
      .filter((r) => r.projectId === projectId)
      .map((r) => r.title),
  );

  let createdR = 0;
  let skippedR = 0;

  for (const def of routineDefs) {
    const key = def.assigneeFluxoAgentKey;
    const assigneeId = typeof key === "string" ? byKey.get(key.trim()) : null;
    if (!assigneeId) {
      console.warn(`[warn] Agente com fluxoAgentKey="${key}" não encontrado — rotina omitida: ${def.title}`);
      skippedR++;
      continue;
    }

    if (titlesInProject.has(def.title)) {
      console.log(`[skip] Rotina já existe: ${def.title}`);
      skippedR++;
      continue;
    }

    let goalId = null;
    if (typeof def.goalKey === "string" && def.goalKey.trim()) {
      goalId = goalIdByKey.get(def.goalKey.trim()) ?? null;
      if (!goalId) {
        console.warn(`[warn] goalKey "${def.goalKey}" sem objetivo no Paperclip — rotina sem goalId. Corra: node scripts/paperclip-seed-fluxo-goals.mjs`);
      }
    }

    const routinePayload = {
      projectId,
      title: def.title,
      description: def.description ?? null,
      assigneeAgentId: assigneeId,
      priority: def.priority ?? "medium",
      status: def.status ?? "active",
      concurrencyPolicy: def.concurrencyPolicy ?? "coalesce_if_active",
      catchUpPolicy: def.catchUpPolicy ?? "skip_missed",
      ...(goalId ? { goalId } : {}),
    };

    const routine = await fetchJson(`/api/companies/${companyId}/routines`, {
      method: "POST",
      body: JSON.stringify(routinePayload),
    });

    const triggers = Array.isArray(def.triggers) ? def.triggers : [];
    for (const t of triggers) {
      await fetchJson(`/api/routines/${routine.id}/triggers`, {
        method: "POST",
        body: JSON.stringify(t),
      });
    }

    titlesInProject.add(def.title);
    console.log(`[ok] Rotina: ${def.title} → agente ${key} (${triggers.length} gatilho(s))`);
    createdR++;
  }

  console.log(`\nResumo: projeto «${project.name}», ${createdR} rotina(s) criada(s), ${skippedR} ignorada(s).`);
  console.log("Na UI Paperclip: Projeto → Rotinas; dispare manualmente ou aguarde o cron.");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

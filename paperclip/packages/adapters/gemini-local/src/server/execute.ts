import fs from "node:fs/promises";
import type { Dirent } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AdapterExecutionContext, AdapterExecutionResult } from "@paperclipai/adapter-utils";
import {
  asBoolean,
  asNumber,
  asString,
  asStringArray,
  buildPaperclipEnv,
  ensureAbsoluteDirectory,
  ensureCommandResolvable,
  ensurePaperclipSkillSymlink,
  joinPromptSections,
  augmentLocalCliPathInEnv,
  ensurePathInEnv,
  resolveCommandPath,
  readPaperclipRuntimeSkillEntries,
  resolvePaperclipDesiredSkillNames,
  removeMaintainerOnlySkillSymlinks,
  parseObject,
  redactEnvForLogs,
  renderTemplate,
  runChildProcess,
} from "@paperclipai/adapter-utils/server-utils";
import { DEFAULT_GEMINI_LOCAL_MODEL, resolveGeminiLocalModelId } from "../index.js";
import {
  describeGeminiFailure,
  detectGeminiAuthRequired,
  isGeminiTurnLimitResult,
  isGeminiUnknownSessionError,
  parseGeminiJsonl,
} from "./parse.js";
import { firstNonEmptyLine } from "./utils.js";

const __moduleDir = path.dirname(fileURLToPath(import.meta.url));

function hasNonEmptyEnvValue(env: Record<string, string>, key: string): boolean {
  const raw = env[key];
  return typeof raw === "string" && raw.trim().length > 0;
}

/**
 * Coloca o diretório do `node` que executa o Paperclip no início do PATH.
 * Em Linux com Node 18 em `/usr/bin` e o servidor em Node 20+ (ex. nvm), `npx -y @google/gemini-cli`
 * usava o Node antigo e falhava com `Invalid regular expression flags` (regex `/v` exige Node 20+).
 */
function prependPaperclipNodeBinDir(env: NodeJS.ProcessEnv): void {
  const binDir = path.dirname(process.execPath);
  if (!binDir || binDir === ".") return;
  const sep = path.delimiter;
  const prependKey = (key: "PATH" | "Path") => {
    const cur = env[key];
    if (typeof cur !== "string" || cur.length === 0) return;
    const parts = cur.split(sep).filter(Boolean);
    if (parts.includes(binDir)) return;
    env[key] = `${binDir}${sep}${cur}`;
  };
  prependKey("PATH");
  if (process.platform === "win32") {
    prependKey("Path");
  }
}

function resolveGeminiBillingType(env: Record<string, string>): "api" | "subscription" {
  return hasNonEmptyEnvValue(env, "GEMINI_API_KEY") || hasNonEmptyEnvValue(env, "GOOGLE_API_KEY")
    ? "api"
    : "subscription";
}

function renderPaperclipEnvNote(env: Record<string, string>): string {
  const paperclipKeys = Object.keys(env)
    .filter((key) => key.startsWith("PAPERCLIP_"))
    .sort();
  if (paperclipKeys.length === 0) return "";
  return [
    "Paperclip runtime note:",
    `The following PAPERCLIP_* environment variables are available in this run: ${paperclipKeys.join(", ")}`,
    "Do not assume these variables are missing without checking your shell environment.",
    "",
    "",
  ].join("\n");
}

function renderWindowsShellCurlNote(): string {
  if (process.platform !== "win32") return "";
  return [
    "Windows shell note:",
    'In PowerShell, `curl` is an alias for Invoke-WebRequest — it does NOT accept curl flags like -s. Always use **curl.exe**.',
    "Do NOT wrap commands in `powershell.exe -Command \"...\"` with JSON-style \\\" escapes — that breaks @{ ... } hashtables and produces ParserError / IncompleteHashLiteral.",
    "Prefer ONE line as the whole command (run_shell_command usually already uses PowerShell). Bad: nested PowerShell + escaped quotes. Good: see API examples below.",
    "",
    "",
  ].join("\n");
}

function renderApiAccessNote(env: Record<string, string>): string {
  const win = renderWindowsShellCurlNote();
  if (!hasNonEmptyEnvValue(env, "PAPERCLIP_API_URL") || !hasNonEmptyEnvValue(env, "PAPERCLIP_API_KEY")) {
    return win;
  }
  return [
    win,
    "Paperclip API access note:",
    "Use run_shell_command with a single command string (no nested powershell.exe unless you know quoting). PAPERCLIP_API_URL is the server origin; paths below add /api/...",
    "GET example (PowerShell, one line):",
    `  run_shell_command({ command: "curl.exe -s -H \\"Authorization: Bearer $env:PAPERCLIP_API_KEY\\" \\"$($env:PAPERCLIP_API_URL)/api/agents/me\\"" })`,
    "GET example (CMD — avoids PowerShell hashtable quoting; %VAR% reads inherited env):",
    `  run_shell_command({ command: "cmd.exe /c curl.exe -s -H \\"Authorization: Bearer %PAPERCLIP_API_KEY%\\" \\"%PAPERCLIP_API_URL%/api/agents/me/inbox-lite\\"" })`,
    "POST/PATCH example:",
    `  run_shell_command({ command: "curl.exe -s -X POST -H \\"Authorization: Bearer $env:PAPERCLIP_API_KEY\\" -H 'Content-Type: application/json' -H \\"X-Paperclip-Run-Id: $env:PAPERCLIP_RUN_ID\\" -d '{...}' \\"$($env:PAPERCLIP_API_URL)/api/issues/{id}/checkout\\"" })`,
    "",
    "",
  ].join("\n");
}

function geminiSkillsHome(): string {
  return path.join(os.homedir(), ".gemini", "skills");
}

async function workspaceHasAgentsSkill(cwd: string, runtimeName: string): Promise<boolean> {
  const skillMd = path.join(cwd, ".agents", "skills", runtimeName, "SKILL.md");
  try {
    await fs.access(skillMd);
    return true;
  } catch {
    return false;
  }
}

/** Remove ~/.gemini/skills/<name> (symlink, file, or copied dir) so the CLI does not load two copies. */
async function removeGlobalGeminiSkillPath(target: string): Promise<void> {
  try {
    const st = await fs.lstat(target);
    if (st.isDirectory()) {
      await fs.rm(target, { recursive: true, force: true });
    } else {
      await fs.unlink(target);
    }
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err ? String((err as NodeJS.ErrnoException).code) : "";
    if (code !== "ENOENT") throw err;
  }
}

/**
 * Inject Paperclip skills into `~/.gemini/skills/` via symlinks when the run cwd does **not**
 * already ship the same skill under `.agents/skills/<name>/`. If both exist, Gemini CLI prints
 * "Skill conflict detected" — we prefer the workspace copy and drop the global duplicate.
 */
async function ensureGeminiSkillsInjected(
  onLog: AdapterExecutionContext["onLog"],
  skillsEntries: Array<{ key: string; runtimeName: string; source: string }>,
  desiredSkillNames: string[] | undefined,
  workspaceCwd: string,
): Promise<void> {
  const desiredSet = new Set(desiredSkillNames ?? skillsEntries.map((entry) => entry.key));
  const selectedEntries = skillsEntries.filter((entry) => desiredSet.has(entry.key));
  if (selectedEntries.length === 0) return;

  const skillsHome = geminiSkillsHome();
  try {
    await fs.mkdir(skillsHome, { recursive: true });
  } catch (err) {
    await onLog(
      "stderr",
      `[paperclip] Failed to prepare Gemini skills directory ${skillsHome}: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    return;
  }
  const removedSkills = await removeMaintainerOnlySkillSymlinks(
    skillsHome,
    selectedEntries.map((entry) => entry.runtimeName),
  );
  for (const skillName of removedSkills) {
    await onLog(
      "stderr",
      `[paperclip] Removed maintainer-only Gemini skill "${skillName}" from ${skillsHome}\n`,
    );
  }

  const ws = workspaceCwd.trim();
  for (const entry of selectedEntries) {
    const target = path.join(skillsHome, entry.runtimeName);

    if (ws.length > 0 && (await workspaceHasAgentsSkill(ws, entry.runtimeName))) {
      try {
        await removeGlobalGeminiSkillPath(target);
        await onLog(
          "stderr",
          `[paperclip] Skill "${entry.runtimeName}": using workspace .agents/skills (removed ~/.gemini/skills duplicate).\n`,
        );
      } catch (err) {
        await onLog(
          "stderr",
          `[paperclip] Could not remove duplicate Gemini skill "${entry.runtimeName}": ${err instanceof Error ? err.message : String(err)}\n`,
        );
      }
      continue;
    }

    try {
      const result = await ensurePaperclipSkillSymlink(entry.source, target);
      if (result === "skipped") continue;
      await onLog(
        "stderr",
        `[paperclip] ${result === "repaired" ? "Repaired" : "Linked"} Gemini skill: ${entry.key}\n`,
      );
    } catch (err) {
      await onLog(
        "stderr",
        `[paperclip] Failed to link Gemini skill "${entry.key}": ${err instanceof Error ? err.message : String(err)}\n`,
      );
    }
  }
}

export async function execute(ctx: AdapterExecutionContext): Promise<AdapterExecutionResult> {
  const { runId, agent, runtime, config, context, onLog, onMeta, onSpawn, authToken } = ctx;

  const promptTemplate = asString(
    config.promptTemplate,
    "You are agent {{agent.id}} ({{agent.name}}). Continue your Paperclip work.",
  );
  const command = asString(config.command, "gemini");
  const model = resolveGeminiLocalModelId(asString(config.model, DEFAULT_GEMINI_LOCAL_MODEL));
  const sandbox = asBoolean(config.sandbox, false);

  const workspaceContext = parseObject(context.paperclipWorkspace);
  const workspaceCwd = asString(workspaceContext.cwd, "");
  const workspaceSource = asString(workspaceContext.source, "");
  const workspaceId = asString(workspaceContext.workspaceId, "");
  const workspaceRepoUrl = asString(workspaceContext.repoUrl, "");
  const workspaceRepoRef = asString(workspaceContext.repoRef, "");
  const agentHome = asString(workspaceContext.agentHome, "");
  const workspaceHints = Array.isArray(context.paperclipWorkspaces)
    ? context.paperclipWorkspaces.filter(
      (value): value is Record<string, unknown> => typeof value === "object" && value !== null,
    )
    : [];
  const configuredCwd = asString(config.cwd, "");
  const useConfiguredInsteadOfAgentHome = workspaceSource === "agent_home" && configuredCwd.length > 0;
  const effectiveWorkspaceCwd = useConfiguredInsteadOfAgentHome ? "" : workspaceCwd;
  const cwd = effectiveWorkspaceCwd || configuredCwd || process.cwd();
  await ensureAbsoluteDirectory(cwd, { createIfMissing: true });
  const geminiSkillEntries = await readPaperclipRuntimeSkillEntries(config, __moduleDir);
  const desiredGeminiSkillNames = resolvePaperclipDesiredSkillNames(config, geminiSkillEntries);
  await ensureGeminiSkillsInjected(onLog, geminiSkillEntries, desiredGeminiSkillNames, cwd);

  const envConfig = parseObject(config.env);
  const hasExplicitApiKey =
    typeof envConfig.PAPERCLIP_API_KEY === "string" && envConfig.PAPERCLIP_API_KEY.trim().length > 0;
  const env: Record<string, string> = { ...buildPaperclipEnv(agent) };
  env.PAPERCLIP_RUN_ID = runId;
  const wakeTaskId =
    (typeof context.taskId === "string" && context.taskId.trim().length > 0 && context.taskId.trim()) ||
    (typeof context.issueId === "string" && context.issueId.trim().length > 0 && context.issueId.trim()) ||
    null;
  const wakeReason =
    typeof context.wakeReason === "string" && context.wakeReason.trim().length > 0
      ? context.wakeReason.trim()
      : null;
  const wakeCommentId =
    (typeof context.wakeCommentId === "string" && context.wakeCommentId.trim().length > 0 && context.wakeCommentId.trim()) ||
    (typeof context.commentId === "string" && context.commentId.trim().length > 0 && context.commentId.trim()) ||
    null;
  const approvalId =
    typeof context.approvalId === "string" && context.approvalId.trim().length > 0
      ? context.approvalId.trim()
      : null;
  const approvalStatus =
    typeof context.approvalStatus === "string" && context.approvalStatus.trim().length > 0
      ? context.approvalStatus.trim()
      : null;
  const linkedIssueIds = Array.isArray(context.issueIds)
    ? context.issueIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : [];
  if (wakeTaskId) env.PAPERCLIP_TASK_ID = wakeTaskId;
  if (wakeReason) env.PAPERCLIP_WAKE_REASON = wakeReason;
  if (wakeCommentId) env.PAPERCLIP_WAKE_COMMENT_ID = wakeCommentId;
  if (approvalId) env.PAPERCLIP_APPROVAL_ID = approvalId;
  if (approvalStatus) env.PAPERCLIP_APPROVAL_STATUS = approvalStatus;
  if (linkedIssueIds.length > 0) env.PAPERCLIP_LINKED_ISSUE_IDS = linkedIssueIds.join(",");
  if (effectiveWorkspaceCwd) env.PAPERCLIP_WORKSPACE_CWD = effectiveWorkspaceCwd;
  if (workspaceSource) env.PAPERCLIP_WORKSPACE_SOURCE = workspaceSource;
  if (workspaceId) env.PAPERCLIP_WORKSPACE_ID = workspaceId;
  if (workspaceRepoUrl) env.PAPERCLIP_WORKSPACE_REPO_URL = workspaceRepoUrl;
  if (workspaceRepoRef) env.PAPERCLIP_WORKSPACE_REPO_REF = workspaceRepoRef;
  if (agentHome) env.AGENT_HOME = agentHome;
  if (workspaceHints.length > 0) env.PAPERCLIP_WORKSPACES_JSON = JSON.stringify(workspaceHints);

  for (const [key, value] of Object.entries(envConfig)) {
    if (typeof value === "string") env[key] = value;
  }
  /**
   * O Gemini CLI exige `GEMINI_API_KEY`. Ordem: valor já no env do agente → `process.env` do
   * servidor Paperclip → `GOOGLE_API_KEY` (env do agente ou processo). Isto cobre `.env` na
   * raiz do monorepo e evita falha quando existe `GEMINI_API_KEY=` vazio noutro ficheiro.
   */
  if (!hasNonEmptyEnvValue(env, "GEMINI_API_KEY")) {
    const fromProcGemini =
      typeof process.env.GEMINI_API_KEY === "string" && process.env.GEMINI_API_KEY.trim().length > 0
        ? process.env.GEMINI_API_KEY.trim()
        : null;
    if (fromProcGemini) {
      env.GEMINI_API_KEY = fromProcGemini;
    }
  }
  if (!hasNonEmptyEnvValue(env, "GEMINI_API_KEY")) {
    const fromGoogleEnv = hasNonEmptyEnvValue(env, "GOOGLE_API_KEY") ? env.GOOGLE_API_KEY : null;
    const fromProcessGoogle =
      typeof process.env.GOOGLE_API_KEY === "string" && process.env.GOOGLE_API_KEY.trim().length > 0
        ? process.env.GOOGLE_API_KEY.trim()
        : null;
    const googleKey = fromGoogleEnv ?? fromProcessGoogle;
    if (googleKey) {
      env.GEMINI_API_KEY = googleKey;
    }
  }
  if (!hasExplicitApiKey && authToken) {
    env.PAPERCLIP_API_KEY = authToken;
  }
  /**
   * `runChildProcess` já faz merge com `process.env`, por isso `PAPERCLIP_API_KEY` em
   * `paperclip/.env` chegava ao `gemini` — mas a nota de runtime e `renderApiAccessNote`
   * só olham para este objeto `env`, e o modelo concluía (errado) que a chave não existia.
   */
  if (!hasNonEmptyEnvValue(env, "PAPERCLIP_API_KEY")) {
    const fromProc =
      typeof process.env.PAPERCLIP_API_KEY === "string" && process.env.PAPERCLIP_API_KEY.trim().length > 0
        ? process.env.PAPERCLIP_API_KEY.trim()
        : null;
    if (fromProc) {
      env.PAPERCLIP_API_KEY = fromProc;
    }
  }
  const effectiveEnv = Object.fromEntries(
    Object.entries({ ...process.env, ...env }).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
  const billingType = resolveGeminiBillingType(effectiveEnv);
  const runtimeEnv = ensurePathInEnv(augmentLocalCliPathInEnv(effectiveEnv));
  prependPaperclipNodeBinDir(runtimeEnv);
  const resolvedGeminiBinary = await resolveCommandPath(command, cwd, runtimeEnv);
  let spawnCommand = command;
  let spawnCliPrefixArgs: string[] = [];
  if (!resolvedGeminiBinary) {
    if (command === "gemini") {
      const npxPath = await resolveCommandPath("npx", cwd, runtimeEnv);
      if (npxPath) {
        spawnCommand = "npx";
        spawnCliPrefixArgs = ["-y", "@google/gemini-cli"];
        await onLog(
          "stderr",
          `[paperclip] "gemini" not in PATH; running Gemini CLI via: ${spawnCommand} ${spawnCliPrefixArgs.join(" ")}\n`,
        );
      }
    }
  }
  if (!resolvedGeminiBinary && spawnCliPrefixArgs.length === 0) {
    await ensureCommandResolvable(command, cwd, runtimeEnv);
  }

  const spawnEnv: Record<string, string> = { ...env };
  if (typeof runtimeEnv.PATH === "string" && runtimeEnv.PATH.length > 0) {
    spawnEnv.PATH = runtimeEnv.PATH;
  }
  if (process.platform === "win32" && typeof runtimeEnv.Path === "string" && runtimeEnv.Path.length > 0) {
    spawnEnv.Path = runtimeEnv.Path;
  }

  const timeoutSec = asNumber(config.timeoutSec, 0);
  const graceSec = asNumber(config.graceSec, 20);
  const extraArgs = (() => {
    const fromExtraArgs = asStringArray(config.extraArgs);
    if (fromExtraArgs.length > 0) return fromExtraArgs;
    return asStringArray(config.args);
  })();

  const runtimeSessionParams = parseObject(runtime.sessionParams);
  const runtimeSessionId = asString(runtimeSessionParams.sessionId, runtime.sessionId ?? "");
  const runtimeSessionCwd = asString(runtimeSessionParams.cwd, "");
  const canResumeSession =
    runtimeSessionId.length > 0 &&
    (runtimeSessionCwd.length === 0 || path.resolve(runtimeSessionCwd) === path.resolve(cwd));
  const sessionId = canResumeSession ? runtimeSessionId : null;
  if (runtimeSessionId && !canResumeSession) {
    await onLog(
      "stdout",
      `[paperclip] Gemini session "${runtimeSessionId}" was saved for cwd "${runtimeSessionCwd}" and will not be resumed in "${cwd}".\n`,
    );
  }

  const instructionsFilePath = asString(config.instructionsFilePath, "").trim();
  const instructionsDir = instructionsFilePath ? `${path.dirname(instructionsFilePath)}/` : "";
  let instructionsPrefix = "";
  if (instructionsFilePath) {
    try {
      const instructionsContents = await fs.readFile(instructionsFilePath, "utf8");
      instructionsPrefix =
        `${instructionsContents}\n\n` +
        `The above agent instructions were loaded from ${instructionsFilePath}. ` +
        `Resolve any relative file references from ${instructionsDir}.\n\n`;
      await onLog(
        "stdout",
        `[paperclip] Loaded agent instructions file: ${instructionsFilePath}\n`,
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      await onLog(
        "stdout",
        `[paperclip] Warning: could not read agent instructions file "${instructionsFilePath}": ${reason}\n`,
      );
    }
  }
  const commandNotes = (() => {
    const notes: string[] = ["Prompt is passed to Gemini via stdin for non-interactive execution."];
    notes.push("Added --approval-mode yolo for unattended execution.");
    if (spawnCliPrefixArgs.length > 0) {
      notes.push(`Gemini binary resolved via ${spawnCommand} ${spawnCliPrefixArgs.join(" ")} (gemini not in PATH).`);
    }
    if (!instructionsFilePath) return notes;
    if (instructionsPrefix.length > 0) {
      notes.push(
        `Loaded agent instructions from ${instructionsFilePath}`,
        `Prepended instructions + path directive to prompt (relative references from ${instructionsDir}).`,
      );
      return notes;
    }
    notes.push(
      `Configured instructionsFilePath ${instructionsFilePath}, but file could not be read; continuing without injected instructions.`,
    );
    return notes;
  })();

  const bootstrapPromptTemplate = asString(config.bootstrapPromptTemplate, "");
  const templateData = {
    agentId: agent.id,
    companyId: agent.companyId,
    runId,
    company: { id: agent.companyId },
    agent,
    run: { id: runId, source: "on_demand" },
    context,
  };
  const renderedPrompt = renderTemplate(promptTemplate, templateData);
  const renderedBootstrapPrompt =
    !sessionId && bootstrapPromptTemplate.trim().length > 0
      ? renderTemplate(bootstrapPromptTemplate, templateData).trim()
      : "";
  const sessionHandoffNote = asString(context.paperclipSessionHandoffMarkdown, "").trim();
  const paperclipEnvNote = renderPaperclipEnvNote(env);
  const apiAccessNote = renderApiAccessNote(env);
  const prompt = joinPromptSections([
    instructionsPrefix,
    renderedBootstrapPrompt,
    sessionHandoffNote,
    paperclipEnvNote,
    apiAccessNote,
    renderedPrompt,
  ]);
  const promptMetrics = {
    promptChars: prompt.length,
    instructionsChars: instructionsPrefix.length,
    bootstrapPromptChars: renderedBootstrapPrompt.length,
    sessionHandoffChars: sessionHandoffNote.length,
    runtimeNoteChars: paperclipEnvNote.length + apiAccessNote.length,
    heartbeatPromptChars: renderedPrompt.length,
  };

  const buildArgs = (resumeSessionId: string | null) => {
    const args = ["--output-format", "stream-json"];
    if (resumeSessionId) args.push("--resume", resumeSessionId);
    if (model && model !== "auto") args.push("--model", model);
    args.push("--approval-mode", "yolo");
    if (sandbox) {
      args.push("--sandbox");
    } else {
      args.push("--sandbox=none");
    }
    if (extraArgs.length > 0) args.push(...extraArgs);
    return args;
  };

  const runAttempt = async (resumeSessionId: string | null) => {
    const args = [...spawnCliPrefixArgs, ...buildArgs(resumeSessionId)];
    if (onMeta) {
      await onMeta({
        adapterType: "gemini_local",
        command: spawnCommand,
        cwd,
        commandNotes,
        commandArgs: args.map((value, index) => (
          index === args.length - 1 ? `<prompt ${prompt.length} chars>` : value
        )),
        env: redactEnvForLogs(spawnEnv),
        prompt,
        promptMetrics,
        context,
      });
    }

    const proc = await runChildProcess(runId, spawnCommand, args, {
      cwd,
      env: spawnEnv,
      stdin: prompt,
      timeoutSec,
      graceSec,
      onSpawn,
      onLog,
    });
    return {
      proc,
      parsed: parseGeminiJsonl(proc.stdout),
    };
  };

  const toResult = (
    attempt: {
      proc: {
        exitCode: number | null;
        signal: string | null;
        timedOut: boolean;
        stdout: string;
        stderr: string;
      };
      parsed: ReturnType<typeof parseGeminiJsonl>;
    },
    clearSessionOnMissingSession = false,
    isRetry = false,
  ): AdapterExecutionResult => {
    const authMeta = detectGeminiAuthRequired({
      parsed: attempt.parsed.resultEvent,
      stdout: attempt.proc.stdout,
      stderr: attempt.proc.stderr,
    });

    if (attempt.proc.timedOut) {
      return {
        exitCode: attempt.proc.exitCode,
        signal: attempt.proc.signal,
        timedOut: true,
        errorMessage: `Timed out after ${timeoutSec}s`,
        errorCode: authMeta.requiresAuth ? "gemini_auth_required" : null,
        clearSession: clearSessionOnMissingSession,
      };
    }

    const clearSessionForTurnLimit = isGeminiTurnLimitResult(attempt.parsed.resultEvent, attempt.proc.exitCode);

    // On retry, don't fall back to old session ID — the old session was stale
    const canFallbackToRuntimeSession = !isRetry;
    const resolvedSessionId = attempt.parsed.sessionId
      ?? (canFallbackToRuntimeSession ? (runtimeSessionId ?? runtime.sessionId ?? null) : null);
    const resolvedSessionParams = resolvedSessionId
      ? ({
        sessionId: resolvedSessionId,
        cwd,
        ...(workspaceId ? { workspaceId } : {}),
        ...(workspaceRepoUrl ? { repoUrl: workspaceRepoUrl } : {}),
        ...(workspaceRepoRef ? { repoRef: workspaceRepoRef } : {}),
      } as Record<string, unknown>)
      : null;
    const parsedError = typeof attempt.parsed.errorMessage === "string" ? attempt.parsed.errorMessage.trim() : "";
    const stderrLine = firstNonEmptyLine(attempt.proc.stderr);
    const structuredFailure = attempt.parsed.resultEvent
      ? describeGeminiFailure(attempt.parsed.resultEvent)
      : null;
    const fallbackErrorMessage =
      parsedError ||
      structuredFailure ||
      stderrLine ||
      `Gemini exited with code ${attempt.proc.exitCode ?? -1}`;

    return {
      exitCode: attempt.proc.exitCode,
      signal: attempt.proc.signal,
      timedOut: false,
      errorMessage: (attempt.proc.exitCode ?? 0) === 0 ? null : fallbackErrorMessage,
      errorCode: (attempt.proc.exitCode ?? 0) !== 0 && authMeta.requiresAuth ? "gemini_auth_required" : null,
      usage: attempt.parsed.usage,
      sessionId: resolvedSessionId,
      sessionParams: resolvedSessionParams,
      sessionDisplayId: resolvedSessionId,
      provider: "google",
      biller: "google",
      model,
      billingType,
      costUsd: attempt.parsed.costUsd,
      resultJson: attempt.parsed.resultEvent ?? {
        stdout: attempt.proc.stdout,
        stderr: attempt.proc.stderr,
      },
      summary: attempt.parsed.summary,
      question: attempt.parsed.question,
      clearSession: clearSessionForTurnLimit || Boolean(clearSessionOnMissingSession && !resolvedSessionId),
    };
  };

  const initial = await runAttempt(sessionId);
  if (
    sessionId &&
    !initial.proc.timedOut &&
    (initial.proc.exitCode ?? 0) !== 0 &&
    isGeminiUnknownSessionError(initial.proc.stdout, initial.proc.stderr)
  ) {
    await onLog(
      "stdout",
      `[paperclip] Gemini resume session "${sessionId}" is unavailable; retrying with a fresh session.\n`,
    );
    const retry = await runAttempt(null);
    return toResult(retry, true, true);
  }

  return toResult(initial);
}

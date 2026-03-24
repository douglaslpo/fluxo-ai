export const type = "gemini_local";
export const label = "Gemini CLI (local)";

/**
 * Predefinição estável para free tier: `auto` no Gemini CLI tende a `gemini-3.x` / Pro com quota 0.
 * Agentes com `model: "auto"` na config são mapeados para flash-lite em runtime (ver `resolveGeminiLocalModelId`).
 */
export const DEFAULT_GEMINI_LOCAL_MODEL = "gemini-2.5-flash-lite";

/**
 * Resolve o id passado ao `gemini --model`.
 * - `auto` na config do agente → `PAPERCLIP_GEMINI_LOCAL_MODEL_FALLBACK` ou `gemini-2.5-flash-lite`.
 * - Defina `PAPERCLIP_GEMINI_LOCAL_MODEL_FALLBACK=auto` no servidor para voltar ao comportamento antigo (CLI escolhe o modelo).
 */
export function resolveGeminiLocalModelId(configured: string | undefined | null): string {
  const raw = typeof configured === "string" ? configured.trim() : "";
  const base = raw.length > 0 ? raw : DEFAULT_GEMINI_LOCAL_MODEL;
  if (base !== "auto") return base;
  const fallback = process.env.PAPERCLIP_GEMINI_LOCAL_MODEL_FALLBACK?.trim();
  if (fallback === "auto") return "auto";
  return fallback && fallback.length > 0 ? fallback : "gemini-2.5-flash-lite";
}

export const models = [
  { id: DEFAULT_GEMINI_LOCAL_MODEL, label: "Gemini 2.5 Flash Lite (predefinido)" },
  { id: "auto", label: "Auto (CLI escolhe — pode esgotar quota free tier)" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
  { id: "gemini-2.0-flash-lite", label: "Gemini 2.0 Flash Lite" },
];

export const agentConfigurationDoc = `# gemini_local agent configuration

Adapter: gemini_local

Use when:
- You want Paperclip to run the Gemini CLI locally on the host machine
- You want Gemini chat sessions resumed across heartbeats with --resume
- You want Paperclip skills injected locally without polluting the global environment

Don't use when:
- You need webhook-style external invocation (use http or openclaw_gateway)
- You only need a one-shot script without an AI coding agent loop (use process)
- Neither \`gemini\` nor \`npx\` is available on the machine that runs Paperclip (default command \`gemini\` falls back to \`npx -y @google/gemini-cli\` when \`npx\` is in PATH)

Core fields:
- cwd (string, optional): default absolute working directory fallback for the agent process (created if missing when possible)
- instructionsFilePath (string, optional): absolute path to a markdown instructions file prepended to the run prompt
- promptTemplate (string, optional): run prompt template
- model (string, optional): Gemini model id. Default Paperclip: gemini-2.5-flash-lite. The literal value auto is mapped to flash-lite unless PAPERCLIP_GEMINI_LOCAL_MODEL_FALLBACK is set on the server.
- sandbox (boolean, optional): run in sandbox mode (default: false, passes --sandbox=none)
- command (string, optional): defaults to "gemini" (if not in PATH, adapter tries \`npx -y @google/gemini-cli\`)
- extraArgs (string[], optional): additional CLI args
- env (object, optional): KEY=VALUE environment variables

Operational fields:
- timeoutSec (number, optional): run timeout in seconds
- graceSec (number, optional): SIGTERM grace period in seconds

Notes:
- Runs pass the prompt on stdin (non-interactive).
- Sessions resume with --resume when stored session cwd matches the current cwd.
- Paperclip auto-injects local skills into \`~/.gemini/skills/\` via symlinks, so the CLI can discover both credentials and skills in their natural location.
- Authentication can use GEMINI_API_KEY / GOOGLE_API_KEY or local Gemini CLI login.
- When \`gemini\` is not in PATH, the adapter runs \`npx -y @google/gemini-cli\` using the **same Node** as the Paperclip server (PATH prepends \`dirname(process.execPath)\`); the Gemini CLI and its deps require **Node 20+** (global Node 18 in /usr/bin would otherwise break with regex / invalid flags).
`;

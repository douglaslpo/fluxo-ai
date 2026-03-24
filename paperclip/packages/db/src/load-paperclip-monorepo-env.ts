import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { config as loadEnv } from "dotenv";

/**
 * Resolve a raiz do monorepo Paperclip (package.json name === "paperclip").
 * Com pnpm, `import.meta.url` pode apontar para cópias na store — o walk falha nalguns setups.
 */
function findPaperclipRootByWalking(fromFileUrl: string): string | null {
  let dir = path.dirname(fileURLToPath(fromFileUrl));
  for (let i = 0; i < 14; i++) {
    const pkgPath = path.join(dir, "package.json");
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { name?: string };
        if (pkg.name === "paperclip") {
          return dir;
        }
      } catch {
        /* ignore */
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * Carrega `paperclip/.env` para migrate, migration-status (pnpm dev) e seed.
 * Ordem: cwd `./.env` antes de `../../.env` — com cwd na raiz `paperclip/`, ../../ seria o repo Fluxo.
 */
export function loadPaperclipMonorepoRootEnv(fromFileUrl: string): void {
  const tried = new Set<string>();

  function tryLoad(absPath: string): void {
    const resolved = path.resolve(absPath);
    if (tried.has(resolved)) return;
    tried.add(resolved);
    if (existsSync(resolved)) {
      // quiet: obrigatório — migration-status --json só pode escrever JSON em stdout (dev-runner faz parse)
      loadEnv({ path: resolved, override: true, quiet: true });
    }
  }

  const fromWalk = findPaperclipRootByWalking(fromFileUrl);
  if (fromWalk) {
    tryLoad(path.join(fromWalk, ".env"));
  }

  const cwd = process.cwd();
  // `pnpm dev` → migration-status com cwd = raiz `paperclip/` — `./.env` tem de vir antes de `../../.env`
  // (senão ../../.env aponta para a raiz do repo Fluxo).
  tryLoad(path.resolve(cwd, ".env"));
  tryLoad(path.resolve(cwd, "../.env"));
  tryLoad(path.resolve(cwd, "../../.env"));

  const homeEnv = path.join(os.homedir(), ".paperclip/instances/default/.env");
  if (existsSync(homeEnv)) {
    loadEnv({ path: homeEnv, override: false, quiet: true });
  }

  if (!process.env.DATABASE_URL?.trim()) {
    console.warn(
      "[@paperclipai/db] DATABASE_URL ausente: grava `paperclip/.env` (ex.: copie .env.example) ou defina em ~/.paperclip/instances/default/.env — senão o migrate usa Postgres embutido.",
    );
  }
}

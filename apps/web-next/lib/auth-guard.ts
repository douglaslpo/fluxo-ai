/**
 * Rotas acessíveis sem sessão (token) no cliente.
 * Todo o resto da app web-next exige login em /entrada.
 */
export function isAuthExemptPath(pathname: string): boolean {
  if (pathname === "/entrada") return true;
  if (pathname.startsWith("/entrada/")) return true;
  return false;
}

/**
 * Destino seguro após login — só caminhos relativos internos.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  if (trimmed.includes("://")) return "/";
  if (trimmed.startsWith("/entrada")) return "/";
  return trimmed;
}

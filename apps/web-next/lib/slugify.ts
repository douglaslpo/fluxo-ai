/**
 * Gera um identificador técnico (slug) a partir do nome da empresa —
 * minúsculas, sem acentos, apenas letras, números e hífens.
 * Retorna null se não houver base suficiente após normalizar.
 */
export function slugifyCompanyName(raw: string): string | null {
  const s = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return s.length > 0 ? s : null;
}

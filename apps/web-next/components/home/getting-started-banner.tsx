import Link from "next/link";

const ADMIN_DEFAULT = process.env.NEXT_PUBLIC_FLUXO_ADMIN_URL?.trim() || "http://localhost:3001";

/**
 * Orientação mínima — evita blocos longos; detalhes ficam nos cartões abaixo.
 * A barra «Stack local» no topo abre Admin, Paperclip e documentação da API.
 */
export function GettingStartedBanner() {
  return (
    <div className="rounded-lg border border-brand-100/80 bg-brand-50/40 px-4 py-3 sm:px-5 print:hidden">
      <p className="text-center text-xs font-medium text-slate-700 sm:text-left">
        <span className="font-semibold text-brand-800">Primeiros passos:</span>{" "}
        <span className="text-slate-600">
          <Link href="/entrada" className="font-semibold text-brand-800 underline-offset-2 hover:underline">
            Conta e empresa
          </Link>{" "}
          → explorar caixa e títulos abaixo (primeira vez: criar empresa só se o admin ainda não o fez).
        </span>
      </p>
      <p className="mt-2 text-center text-[11px] text-slate-500 sm:text-left">
        <span className="font-semibold text-slate-600">Dev local:</span> use a faixa{" "}
        <strong className="text-slate-700">Stack local</strong> no topo ou{" "}
        <a
          href={ADMIN_DEFAULT}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-brand-800 underline-offset-2 hover:underline"
        >
          Admin global
        </a>{" "}
        para aprovar registos e gerir tenants.
      </p>
    </div>
  );
}

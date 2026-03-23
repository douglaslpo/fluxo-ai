import Link from "next/link";

/**
 * CTA quando não há sessão — direciona para `/entrada` em vez do antigo card técnico na home.
 */
export function SessionPrompt() {
  return (
    <div
      id="sessao"
      className="scroll-mt-32 rounded-2xl border border-amber-200/90 bg-amber-50/60 px-4 py-5 text-center shadow-sm sm:px-6"
    >
      <p className="text-sm font-semibold text-amber-950">Inicie sessão para ver o caixa e os dados da empresa</p>
      <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-amber-900/90">
        O acesso é feito na página <strong>Conta e empresa</strong> com <strong>e-mail e senha</strong>.
      </p>
      <Link
        href="/entrada"
        className="mt-4 inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
      >
        Ir para entrar
      </Link>
      <p className="mt-3 text-[11px] text-amber-900/70">
        Administrador da plataforma? Utilize <strong>admin-web</strong> para criar empresas, utilizadores e integrar
        Paperclip.
      </p>
    </div>
  );
}

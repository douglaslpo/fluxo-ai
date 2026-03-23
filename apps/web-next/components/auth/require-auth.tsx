"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { isAuthExemptPath } from "../../lib/auth-guard";
import { loadFluxoSession } from "../../lib/session";

type Props = {
  children: React.ReactNode;
};

/**
 * Bloqueia a app até existir token na sessão (sessionStorage).
 * Quem não está autenticado é enviado para /entrada?next=...
 */
export function RequireAuth({ children }: Props) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const exempt = isAuthExemptPath(pathname);
  const [allowed, setAllowed] = useState(exempt);

  useEffect(() => {
    if (isAuthExemptPath(pathname)) {
      setAllowed(true);
      return;
    }
    const { token } = loadFluxoSession();
    if (!token) {
      const next = encodeURIComponent(pathname);
      router.replace(`/entrada?next=${next}`);
      return;
    }
    setAllowed(true);
  }, [pathname, router]);

  if (exempt) {
    return <>{children}</>;
  }

  if (!allowed) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center gap-2 bg-slate-50 px-4">
        <p className="text-sm font-medium text-slate-700">A verificar sessão…</p>
        <p className="max-w-sm text-center text-xs text-slate-500">
          Se não estiver autenticado, será redirecionado para entrar com e-mail e senha.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

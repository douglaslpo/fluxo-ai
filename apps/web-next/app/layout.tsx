import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { AppShell } from "../components/layout/app-shell";
import "./globals.css";

const fontSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-fluxo-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Fluxo — Caixa e decisões",
  description:
    "Fluxo de caixa para o seu negócio: entradas, saídas, títulos e visão de liquidez. Assistente inteligente e automações opcionais.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={fontSans.variable} suppressHydrationWarning>
      <body className="min-h-screen font-sans" suppressHydrationWarning>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

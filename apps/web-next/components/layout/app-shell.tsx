"use client";

import type { ReactNode } from "react";

import { RequireAuth } from "../auth/require-auth";
import { AppHeader } from "./app-header";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <AppHeader />
      <RequireAuth>{children}</RequireAuth>
    </>
  );
}

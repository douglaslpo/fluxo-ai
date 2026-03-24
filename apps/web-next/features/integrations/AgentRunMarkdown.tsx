"use client";

import type { ReactNode } from "react";

/**
 * Renderização leve de Markdown comum em relatórios (sem dependência extra).
 * Suporta títulos #/##/###, listas - , negrito **x**, parágrafos.
 */
export function AgentRunMarkdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h4 key={key++} className="mt-4 text-sm font-bold text-slate-900 first:mt-0">
          {trimmed.slice(4)}
        </h4>,
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h3 key={key++} className="mt-5 text-base font-bold text-slate-900 first:mt-0">
          {trimmed.slice(3)}
        </h3>,
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      blocks.push(
        <h2 key={key++} className="mt-5 text-lg font-bold text-slate-900 first:mt-0">
          {trimmed.slice(2)}
        </h2>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const items: string[] = [];
      while (i < lines.length) {
        const L = lines[i]?.trim() ?? "";
        if (L.startsWith("- ") || L.startsWith("* ")) {
          items.push(L.slice(2));
          i += 1;
        } else if (!L) {
          i += 1;
          break;
        } else {
          break;
        }
      }
      blocks.push(
        <ul key={key++} className="my-2 list-inside list-disc space-y-1 text-sm text-slate-800">
          {items.map((it, j) => (
            <li key={j} className="leading-relaxed">
              <InlineMd text={it} />
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    const para: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const next = lines[i] ?? "";
      const nt = next.trim();
      if (!nt) break;
      if (nt.startsWith("#") || nt.startsWith("- ") || nt.startsWith("* ")) break;
      para.push(next);
      i += 1;
    }
    blocks.push(
      <p key={key++} className="my-2 text-sm leading-relaxed text-slate-800">
        <InlineMd text={para.join(" ")} />
      </p>,
    );
  }

  return <div className="agent-run-md max-w-none">{blocks}</div>;
}

function InlineMd({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, idx) => {
        const m = part.match(/^\*\*([^*]+)\*\*$/);
        if (m) {
          return (
            <strong key={idx} className="font-semibold text-slate-900">
              {m[1]}
            </strong>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

"use client";

import { useState } from "react";

export type StickyColor = "blue" | "yellow" | "green";

export interface Sticky {
  /** 1 始まりの行番号 */
  line: number;
  color: StickyColor;
  title: string;
  body: string;
}

export interface CodeStickiesProps {
  filename: string;
  code: string;
  stickies: Sticky[];
}

const TONE: Record<StickyColor, { card: string; chip: string; line: string; label: string }> = {
  blue: { card: "border-sky-200 bg-sky-50", chip: "bg-sky-500", line: "bg-sky-400/20 border-l-sky-400", label: "ファイルの役割" },
  yellow: { card: "border-amber-300 bg-amber-50", chip: "bg-amber-500", line: "bg-amber-400/25 border-l-amber-400", label: "脆弱性ポイント" },
  green: { card: "border-emerald-200 bg-emerald-50", chip: "bg-emerald-500", line: "bg-emerald-400/20 border-l-emerald-400", label: "実務での運用・PR 背景" },
};

/** コードに「ファイルの役割（青）／脆弱性ポイント（黄）／実務での運用（緑）」の付箋を行番号つきで貼る。PC は右横、モバイルはコード直下。 */
export function CodeStickies({ filename, code, stickies }: CodeStickiesProps) {
  const lines = code.split("\n");
  const [closed, setClosed] = useState<Set<number>>(new Set());
  const [focus, setFocus] = useState<number | null>(null);
  const lineColor = new Map<number, StickyColor>();
  for (const s of stickies) if (!lineColor.has(s.line)) lineColor.set(s.line, s.color);

  const toggle = (i: number) => {
    setClosed((prev) => {
      const n = new Set(prev);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
    setFocus(stickies[i].line);
  };

  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]" data-testid="code-stickies">
      <div className="min-w-0 overflow-hidden rounded-md border border-slate-200">
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold text-[#0F172A]">{filename}</div>
        <pre className="overflow-x-auto bg-[#0F172A] py-2 text-[11px] leading-relaxed text-slate-100">
          {lines.map((l, i) => {
            const n = i + 1;
            const c = lineColor.get(n);
            return (
              <div key={i} className={`flex border-l-2 px-3 ${c ? TONE[c].line : "border-l-transparent"} ${focus === n ? "ring-1 ring-inset ring-white/60" : ""}`}>
                <span className="mr-3 w-5 shrink-0 select-none text-right tabular-nums text-slate-500">{n}</span>
                <span className="whitespace-pre">{l || " "}</span>
              </div>
            );
          })}
        </pre>
      </div>
      <ul className="min-w-0 space-y-2" aria-label="コードの付箋">
        {stickies.map((s, i) => {
          const t = TONE[s.color];
          const isClosed = closed.has(i);
          return (
            <li key={i} className={`rounded-md border ${t.card}`}>
              <button type="button" aria-expanded={!isClosed} onClick={() => toggle(i)} className="flex w-full items-start gap-2 px-3 py-2 text-left cursor-pointer" data-sticky={i}>
                <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white ${t.chip}`}>L{s.line}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold text-[#475569]">{t.label}</span>
                  <span className="block text-xs font-semibold leading-snug text-[#0F172A]">{s.title}</span>
                </span>
                <span aria-hidden className="text-xs text-[#64748B]">{isClosed ? "＋" : "－"}</span>
              </button>
              {!isClosed && <p className="px-3 pb-2.5 text-xs leading-relaxed text-[#334155]">{s.body}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { ScaffoldingPilot } from "@/components/scaffolding/ScaffoldingPilot";

/**
 * 実戦の画面（PR 監査・インシデント調査）の下に置く、「基礎を確かめる」足場 UI の入り口。
 * 開くまで、教材データ（別チャンク）は読み込まない。
 */
export function PracticePilotPanel({ id, title, light = false }: { id: "pr-audit" | "incident"; title: string; light?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`rounded-lg border p-3 ${light ? "border-slate-200 bg-slate-50" : "border-white/10 bg-zinc-900/60"}`} data-testid={`practice-pilot-${id}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={`flex w-full items-center justify-between gap-2 text-left text-sm font-semibold cursor-pointer ${light ? "text-[#0F172A]" : "text-zinc-100"}`}>
        <span>🧭 {title}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-3 space-y-4 rounded-md border border-slate-200 bg-white p-4 text-[#0F172A]">
          <ScaffoldingPilot id={id} part="hook" />
          <ScaffoldingPilot id={id} part="middle" />
          <ScaffoldingPilot id={id} part="bridge" />
        </div>
      )}
    </section>
  );
}

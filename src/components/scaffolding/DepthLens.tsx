"use client";

import { useState } from "react";
import { GlossaryText } from "@/components/scaffolding/GlossaryText";

export interface LensLevel {
  paragraphs: string[];
  /** 実務・AI 規約レンズで使う、規約ファイルやコードの例 */
  code?: { label: string; code: string };
}

export interface DepthLensProps {
  title: string;
  simple: LensLevel;
  tech: LensLevel;
  ops: LensLevel;
}

type Level = "simple" | "tech" | "ops";

const TABS: { id: Level; label: string }[] = [
  { id: "simple", label: "💡 たとえ・1行で" },
  { id: "tech", label: "🔧 技術的に" },
  { id: "ops", label: "🏢 実務・AI規約" },
];

function Body({ level }: { level: LensLevel }) {
  return (
    <div className="space-y-2">
      {level.paragraphs.map((p, i) => (
        <p key={i} className="text-sm leading-relaxed text-[#334155]">
          <GlossaryText text={p} />
        </p>
      ))}
      {level.code && (
        <div className="rounded-md border border-slate-200 overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-[#475569]">{level.code.label}</div>
          <pre className="overflow-x-auto bg-[#0F172A] p-3 text-[11px] leading-relaxed text-slate-100 whitespace-pre"><code>{level.code.code}</code></pre>
        </div>
      )}
    </div>
  );
}

/** 説明を薄めずに、理解度（たとえ → 技術 → 実務）を切り替える。PC 幅では「たとえと並べて比較」ができる。 */
export function DepthLens({ title, simple, tech, ops }: DepthLensProps) {
  const [level, setLevel] = useState<Level>("tech");
  const [compare, setCompare] = useState(false);
  const levels = { simple, tech, ops };

  return (
    <section className="rounded-lg border border-slate-200 bg-white" aria-label={`理解度レンズ: ${title}`} data-testid="depth-lens">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
        <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="説明の深さ" className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={level === t.id}
                onClick={() => setLevel(t.id)}
                className={`h-8 whitespace-nowrap rounded px-2.5 text-[11px] font-semibold cursor-pointer ${level === t.id ? "bg-[#0F172A] text-white" : "text-[#475569] hover:bg-white"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={compare}
            onClick={() => setCompare((v) => !v)}
            className={`hidden h-8 rounded-md border px-2.5 text-[11px] font-semibold cursor-pointer lg:inline-flex lg:items-center ${compare ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]" : "border-slate-300 text-[#475569] hover:bg-slate-50"}`}
          >
            ◫ たとえと並べて比較
          </button>
        </div>
      </div>
      <div className="p-4">
        {compare && (
          <div className="hidden gap-4 lg:grid lg:grid-cols-2" data-testid="depth-compare">
            <div className="min-w-0 rounded-md border border-slate-200 p-3">
              <p className="mb-2 text-[11px] font-semibold text-[#1D4ED8]">🔧 技術的に</p>
              <Body level={tech} />
            </div>
            <div className="min-w-0 rounded-md border border-amber-200 bg-amber-50/40 p-3">
              <p className="mb-2 text-[11px] font-semibold text-amber-800">💡 たとえ・1行で</p>
              <Body level={simple} />
            </div>
          </div>
        )}
        <div className={compare ? "lg:hidden" : ""} data-testid="depth-single">
          <Body level={levels[level]} />
        </div>
      </div>
    </section>
  );
}

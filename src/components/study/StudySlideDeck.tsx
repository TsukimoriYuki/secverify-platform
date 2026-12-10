"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, AlertTriangle, Check } from "lucide-react";
import { StudySlide, StudySlideCode } from "@/data/studyData";
import { DiagramBlock } from "./DiagramBlock";
import { GlossaryText } from "@/components/scaffolding/GlossaryText";

interface StudySlideDeckProps {
  slides: StudySlide[];
  /** 末尾スライドからの導線（例: 理解度チェックへ） */
  onFinish?: () => void;
  finishLabel?: string;
}

function CodePanel({ code, tone }: { code: StudySlideCode; tone: "bad" | "good" }) {
  const head = tone === "bad" ? "bg-rose-50 text-rose-800 border-rose-200" : "bg-emerald-50 text-emerald-800 border-emerald-200";
  const mark = tone === "bad" ? "bg-rose-500/25" : "bg-emerald-500/25";
  const lines = code.code.split("\n");
  return (
    <div className="min-w-0 rounded-md border border-slate-200 overflow-hidden">
      <div className={`px-3 py-1.5 text-xs font-semibold border-b ${head}`}>{code.label}</div>
      <pre className="overflow-x-auto bg-[#0F172A] py-2 text-[11px] leading-relaxed font-mono text-slate-100">
        {lines.map((l, i) => (
          <div key={i} className={`flex px-3 ${code.highlightLine === i + 1 ? mark : ""}`}>
            <span className="w-5 shrink-0 select-none text-slate-500 tabular-nums text-right mr-3">{i + 1}</span>
            <span className="whitespace-pre">{l || " "}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}

function SlideBody({ slide }: { slide: StudySlide }) {
  switch (slide.type) {
    case "title":
      return (
        <div className="flex h-full flex-col justify-center gap-4">
          <div className="text-xs font-mono text-[#2563EB]">{slide.eyebrow}</div>
          <h2 className="text-2xl md:text-3xl font-bold text-[#0F172A] leading-tight">{slide.title}</h2>
          <p className="text-sm md:text-base text-[#475569] leading-relaxed"><GlossaryText text={slide.subtitle} /></p>
          <div>
            <div className="text-xs font-semibold text-[#0F172A] mb-1.5">このスライドで身につくこと</div>
            <ul className="space-y-1.5">
              {slide.goals.map((g, i) => (
                <li key={i} className="flex gap-2 text-sm text-[#475569] leading-relaxed">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><GlossaryText text={g} /></span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      );
    case "concept":
      return (
        <div className="space-y-4">
          <h2 className="text-lg md:text-xl font-bold text-[#0F172A]">{slide.title}</h2>
          <div className={`grid gap-4 ${slide.diagram ? "md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]" : ""}`}>
            <ul className="space-y-2">
              {slide.bullets.map((b, i) => (
                <li key={i} className="flex gap-2 text-sm text-[#334155] leading-relaxed">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563EB]" />
                  <span><GlossaryText text={b} /></span>
                </li>
              ))}
            </ul>
            {slide.diagram && <DiagramBlock diagram={slide.diagram} />}
          </div>
        </div>
      );
    case "flow":
      return (
        <div className="space-y-3">
          <h2 className="text-lg md:text-xl font-bold text-[#0F172A]">{slide.title}</h2>
          {slide.summary && <p className="text-sm text-[#475569] leading-relaxed"><GlossaryText text={slide.summary} /></p>}
          <DiagramBlock diagram={slide.flow} />
        </div>
      );
    case "compare":
      return (
        <div className="space-y-3">
          <h2 className="text-lg md:text-xl font-bold text-[#0F172A]">{slide.title}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <CodePanel code={slide.badCode} tone="bad" />
            <CodePanel code={slide.goodCode} tone="good" />
          </div>
          <p className="rounded-md bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 text-sm text-[#1E3A8A] leading-relaxed">
            <span className="font-semibold">要点: </span>
            <GlossaryText text={slide.takeaway} />
          </p>
        </div>
      );
    case "checklist":
      return (
        <div className="space-y-3">
          <h2 className="text-lg md:text-xl font-bold text-[#0F172A]">{slide.title}</h2>
          <ul className="space-y-2">
            {slide.items.map((it, i) => (
              <li key={i} className="flex gap-2.5">
                <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0F172A]"><GlossaryText text={it.point} /></div>
                  <div className="text-xs text-[#64748B] leading-relaxed"><GlossaryText text={it.detail} /></div>
                </div>
              </li>
            ))}
          </ul>
          {slide.warning && (
            <p className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span><GlossaryText text={slide.warning} /></span>
            </p>
          )}
        </div>
      );
  }
}

export function StudySlideDeck({ slides, onFinish, finishLabel = "理解度チェックへ" }: StudySlideDeckProps) {
  const [index, setIndex] = useState(0);
  const last = slides.length - 1;
  const slide = slides[Math.min(index, last)];

  const go = useCallback((n: number) => setIndex(Math.max(0, Math.min(last, n))), [last]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      e.preventDefault();
      setIndex((i) => Math.max(0, Math.min(last, i + (e.key === "ArrowRight" ? 1 : -1))));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  return (
    <div className="space-y-3" role="region" aria-label="スライド解説">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {/* 16:9 基準。中身が多いときはカード内でスクロールし、枠は崩さない */}
        <div className="md:aspect-video min-h-[22rem] md:min-h-[30rem] overflow-y-auto p-5 md:p-8 relative">
          {slide.section && (
            <div className={`${slide.type === "title" ? "absolute right-4 top-3 md:right-6 md:top-5" : "mb-3"} inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]`}>
              {slide.section}
            </div>
          )}
          <SlideBody key={index} slide={slide} />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-[#F8FAFC] px-4 py-2.5">
          <button
            type="button"
            onClick={() => go(index - 1)}
            disabled={index === 0}
            className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            前へ
          </button>
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono tabular-nums text-[#475569]" aria-live="polite">
              {index + 1} / {slides.length}
            </span>
            <div className="flex items-center gap-1.5" role="tablist" aria-label="スライドの選択">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`スライド ${i + 1}`}
                  onClick={() => go(i)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${i === index ? "w-6 bg-[#2563EB]" : "w-2 bg-slate-300 hover:bg-slate-400"}`}
                />
              ))}
            </div>
          </div>
          {index === last && onFinish ? (
            <button
              type="button"
              onClick={onFinish}
              className="h-8 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              {finishLabel}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => go(index + 1)}
              disabled={index === last}
              className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
            >
              次へ
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="rounded-md border border-slate-200 bg-[#F8FAFC] px-4 py-3 min-h-[3.25rem]">
        <div className="text-[11px] font-semibold text-[#64748B] mb-0.5">補足・現場メモ</div>
        <p className="text-xs leading-relaxed text-[#475569]"><GlossaryText text={slide.note ?? "このスライドの補足はありません。"} /></p>
      </div>
      <p className="text-[11px] text-[#94A3B8]">← → キーでもページを送れます。</p>
    </div>
  );
}

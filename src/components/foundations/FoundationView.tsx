"use client";

import { LessonVideoPlayer } from "@/components/video/LessonVideoPlayer";
import { getVideoForTarget } from "@/data/lessonVideos";
import React, { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, LifeBuoy, X } from "lucide-react";
import { FoundationProgress } from "@/types/platform";
import { FoundationDef } from "@/data/foundationData";
import { FOUNDATION_POINTS } from "@/data/roadmapData";
import { FoundationDiagram } from "./FoundationDiagrams";
import { ScaffoldingPilot } from "@/components/scaffolding/ScaffoldingPilot";
import { HttpLab } from "./HttpLab";
import { NetworkLab } from "./NetworkLab";
import { CryptoLab } from "./CryptoLab";
import { SessionLab } from "./SessionLab";
import { LinuxLab } from "./LinuxLab";

interface FoundationViewProps {
  def: FoundationDef;
  progress: FoundationProgress | undefined;
  onBackToMap: () => void;
  onRecordHint: (level: number) => void;
  /** 答え合わせを提出（選んだ選択肢の添字と正誤） */
  onSubmit: (correct: boolean) => void;
  next: { label: string; run: () => void };
}

const HINT_LABELS = ["着眼点", "実験器での確認手順", "結論のヒント"] as const;

function Lab({ id }: { id: FoundationDef["id"] }) {
  switch (id) {
    case "f01":
      return <HttpLab />;
    case "f02":
      return <NetworkLab />;
    case "f03":
      return <CryptoLab />;
    case "f04":
      return <SessionLab />;
    case "f05":
      return <LinuxLab />;
  }
}

export function FoundationView({ def, progress, onBackToMap, onRecordHint, onSubmit, next }: FoundationViewProps) {
  const [selected, setSelected] = useState<number | null>(null);
  // 提出済み（このセッションで答え合わせした、または以前に正解済み）
  const [checked, setChecked] = useState<boolean>(Boolean(progress?.passed));
  const [hintOpen, setHintOpen] = useState(false);
  const [revealed, setRevealed] = useState<number>(progress?.hintsUsed ?? 0);

  const q = def.question;
  const correctIndex = useMemo(() => q.options.findIndex((o) => o.isCorrect), [q.options]);
  const passed = Boolean(progress?.passed);
  const scored = Boolean(progress?.firstTryCorrect);
  const lastCorrect = selected !== null ? selected === correctIndex : passed;
  const reviewOnly = passed && !scored;

  const revealHint = () => {
    const nextLevel = Math.min(3, revealed + 1);
    setRevealed(nextLevel);
    onRecordHint(nextLevel);
  };

  const submit = () => {
    if (selected === null) return;
    setChecked(true);
    onSubmit(selected === correctIndex);
  };

  const retry = () => {
    setSelected(null);
    setChecked(false);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBackToMap}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          学習マップに戻る
        </button>
        <div>
          <p className="text-xs text-[#64748B]">
            Phase 0 · モジュール {String(def.no).padStart(2, "0")} · 約{def.minutes}分
          </p>
          <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-[#0F172A]">{def.title}</h1>
        </div>
      </div>

      {(() => {
        const video = getVideoForTarget(def.id);
        return video ? <LessonVideoPlayer videoId={video.id} variant="collapsible" /> : null;
      })()}

      {/* 1. 考え方 */}
      <section className="space-y-4 border-t border-slate-200 pt-6">
        <h2 className="text-sm font-semibold text-[#0F172A]">1. まず3行で</h2>
        <ol className="space-y-2 text-sm leading-relaxed text-[#0F172A]">
          {def.concept.map((line, i) => (
            <li key={i} className="flex gap-3">
              <span className="font-mono text-xs text-[#94A3B8] pt-0.5 shrink-0">{i + 1}</span>
              <span>{line}</span>
            </li>
          ))}
        </ol>
        <div className="max-w-2xl">
          <FoundationDiagram kind={def.diagram} title={def.title} />
        </div>
      </section>

      <ScaffoldingPilot id={def.id} part="hook" />

      {/* 2. 実験器 */}
      <section className="space-y-4 border-t border-slate-200 pt-6">
        <h2 className="text-sm font-semibold text-[#0F172A]">2. 触って確かめる</h2>
        <Lab id={def.id} />
      </section>

      <ScaffoldingPilot id={def.id} part="middle" />

      {/* 3. 理解度チェック */}
      <section className="space-y-4 border-t border-slate-200 pt-6">
        <h2 className="text-sm font-semibold text-[#0F172A]">3. 理解度チェック</h2>
        <p className="text-sm leading-relaxed text-[#0F172A]">{q.prompt}</p>

        <div className="space-y-2" role="radiogroup" aria-label="選択肢">
          {q.options.map((opt, i) => {
            const isSel = selected === i;
            const showResult = checked;
            const isCorrect = opt.isCorrect;
            let tone = "border-slate-200 hover:bg-[#F8FAFC]";
            if (!showResult && isSel) tone = "border-[#2563EB] bg-[#EFF6FF]";
            if (showResult && isCorrect) tone = "border-emerald-300 bg-emerald-50/50";
            if (showResult && isSel && !isCorrect) tone = "border-rose-300 bg-rose-50/50";
            return (
              <div key={i} className={`rounded-md border px-3 py-2.5 ${tone}`}>
                <label className={`flex items-start gap-3 ${showResult ? "" : "cursor-pointer"}`}>
                  <input
                    type="radio"
                    name={`foundation-${def.id}`}
                    checked={isSel}
                    disabled={showResult}
                    onChange={() => setSelected(i)}
                    className="mt-1 accent-[#2563EB]"
                  />
                  <span className="text-sm text-[#0F172A] leading-relaxed">
                    <span className="font-mono text-xs text-[#64748B] mr-2">{String.fromCharCode(65 + i)}</span>
                    {opt.text}
                  </span>
                  {showResult && isCorrect && <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 ml-auto" />}
                  {showResult && isSel && !isCorrect && <X className="w-4 h-4 text-rose-600 shrink-0 mt-0.5 ml-auto" />}
                </label>
                {showResult && <p className="mt-2 pl-7 text-xs leading-relaxed text-[#475569]">{opt.reason}</p>}
              </div>
            );
          })}
        </div>

        {!checked && (
          <div className="flex flex-wrap items-start gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={selected === null}
              className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
            >
              答え合わせ
            </button>
            <div className="space-y-3 w-full sm:w-auto sm:flex-1">
              <button
                type="button"
                onClick={() => setHintOpen((v) => !v)}
                aria-expanded={hintOpen}
                className="h-9 px-3 rounded-md border border-slate-200 hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LifeBuoy className="w-3.5 h-3.5 text-[#2563EB]" />
                ヘルプ（ヒント）
                <span className="text-[#64748B] font-normal tabular-nums">{revealed}/3</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${hintOpen ? "rotate-180" : ""}`} />
              </button>
              {hintOpen && (
                <div className="max-w-2xl rounded-md bg-[#F8FAFC] px-4 py-3 space-y-3 text-xs">
                  {revealed === 0 && (
                    <p className="text-[#475569]">詰まったら、ヒントを1段階ずつ開けます。まずは実験器を触ってみましょう。</p>
                  )}
                  {q.hints.slice(0, revealed).map((h, i) => (
                    <div key={i} className="space-y-1">
                      <div className="font-semibold text-[#0F172A]">
                        ヒント{i + 1}（{HINT_LABELS[i]}）
                      </div>
                      <p className="text-[#475569] leading-relaxed">{h}</p>
                    </div>
                  ))}
                  {revealed < 3 && (
                    <button type="button" onClick={revealHint} className="font-medium text-[#2563EB] hover:underline cursor-pointer">
                      ヒント{revealed + 1}（{HINT_LABELS[revealed]}）を見る
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className="w-full text-xs text-[#64748B]">
              加点（+{FOUNDATION_POINTS} pts）は、最初の答え合わせで正解したときだけです。答え合わせをすると解説が開くので、以降は復習になります。
            </p>
          </div>
        )}

        {checked && (
          <div className="space-y-5">
            <div className={`text-sm font-semibold ${lastCorrect ? "text-emerald-700" : "text-rose-700"}`}>
              {lastCorrect
                ? scored
                  ? `正解です（+${FOUNDATION_POINTS} pts）`
                  : reviewOnly
                    ? "正解です（解説を見たあとなので復習扱い・加点なし）"
                    : "正解です"
                : "不正解です。全選択肢の理由を確認しましょう。"}
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-[#0F172A]">実務でなぜ重要か</h3>
              <p className="text-sm leading-relaxed text-[#475569]">{def.importance}</p>
              <p className="text-xs text-[#64748B]">直結するモジュール: {def.leadsTo.join(" / ")}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {passed || lastCorrect ? (
                <button
                  type="button"
                  onClick={next.run}
                  className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {next.label}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={retry}
                  className="h-9 px-4 rounded-md border border-slate-300 hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] cursor-pointer"
                >
                  もう一度選ぶ（復習）
                </button>
              )}
              <button
                type="button"
                onClick={onBackToMap}
                className="text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                学習マップに戻る
              </button>
            </div>
          </div>
        )}
      </section>

      <ScaffoldingPilot id={def.id} part="bridge" />
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import {
  LEVELS,
  LEVEL_QUESTIONS,
  LevelDomainId,
  LevelResult,
  evaluateLevel,
} from "@/lib/levelCheck";
import { ALL_MODULES, moduleLabel } from "@/data/roadmapData";

interface LevelCheckModalProps {
  onClose: () => void;
  /** 診断が完了したとき（結果の保存は呼び出し側で行う） */
  onComplete: (result: LevelResult) => void;
  /** 「おすすめから始める」を押したとき */
  onStart: (moduleNo: number) => void;
}

export function LevelCheckModal({ onClose, onComplete, onStart }: LevelCheckModalProps) {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [result, setResult] = useState<LevelResult | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const total = LEVEL_QUESTIONS.length;
  const q = LEVEL_QUESTIONS[step];
  const chosen = q ? picked[q.id] : undefined;

  const finish = () => {
    const byDomain = {} as Record<LevelDomainId, boolean>;
    for (const item of LEVEL_QUESTIONS) {
      byDomain[item.id] = item.options[picked[item.id]]?.isCorrect === true;
    }
    const r = evaluateLevel(byDomain);
    setResult(r);
    onComplete(r);
  };

  const recommended = useMemo(
    () => (result ? ALL_MODULES.find((m) => m.no === result.recommendedNo) : undefined),
    [result],
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="セキュリティレベル診断"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-white border border-slate-200 shadow-lg"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">セキュリティレベル診断</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="w-8 h-8 rounded-md text-[#64748B] hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!result && q && (
          <div className="px-5 py-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span className="font-mono tabular-nums">
                {step + 1} / {total}
              </span>
              <span>{q.domain}</span>
            </div>
            <div className="h-1 rounded-full bg-slate-100" aria-hidden>
              <div className="h-1 rounded-full bg-[#2563EB] transition-all" style={{ width: `${((step + 1) / total) * 100}%` }} />
            </div>
            <p className="text-sm leading-relaxed text-[#0F172A] font-medium">{q.prompt}</p>
            <div className="space-y-2" role="radiogroup" aria-label="選択肢">
              {q.options.map((o, i) => {
                const on = chosen === i;
                return (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPicked((p) => ({ ...p, [q.id]: i }))}
                    className={`w-full text-left rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed cursor-pointer ${
                      on ? "border-[#2563EB] bg-[#EFF6FF] text-[#0F172A]" : "border-slate-200 text-[#334155] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {o.text}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                disabled={step === 0}
                className="h-9 px-3 rounded-md border border-slate-300 text-xs font-semibold text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                前へ
              </button>
              {step < total - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => s + 1)}
                  disabled={chosen === undefined}
                  className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  次へ
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finish}
                  disabled={chosen === undefined}
                  className="h-9 px-4 rounded-md bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  結果を見る
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#64748B]">分からない問題は、推測で選んで大丈夫です。診断は、受講の制限には使いません。</p>
          </div>
        )}

        {result && (
          <div className="px-5 py-5 space-y-4">
            <div>
              <p className="text-xs text-[#64748B]">あなたの現在地</p>
              <p className="mt-1 text-lg font-semibold text-[#0F172A]">
                {LEVELS[result.level].label}
                <span className="ml-2 text-sm font-normal text-[#475569] tabular-nums">
                  {result.score} / {result.total} 問正解
                </span>
              </p>
              <p className="mt-1 text-sm text-[#475569] leading-relaxed">{LEVELS[result.level].description}</p>
            </div>

            <ul className="rounded-lg border border-slate-200 divide-y divide-slate-100">
              {LEVEL_QUESTIONS.map((item) => {
                const ok = item.options[picked[item.id]]?.isCorrect === true;
                return (
                  <li key={item.id} className="px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-[#0F172A]">{item.domain}</span>
                      <span className={ok ? "text-[#059669] font-semibold" : "text-[#B45309] font-semibold"}>
                        {ok ? "正解" : "要復習"}
                      </span>
                    </div>
                    {!ok && <p className="mt-1 text-[#64748B] leading-relaxed">{item.explanation}</p>}
                  </li>
                );
              })}
            </ul>

            {recommended && (
              <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 px-4 py-3">
                <p className="text-xs text-[#64748B]">おすすめの開始位置</p>
                <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">{moduleLabel(recommended)}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setStep(0);
                  setPicked({});
                }}
                className="h-9 px-3 rounded-md border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
              >
                診断をやり直す
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3 rounded-md border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
              >
                学習マップで見る
              </button>
              {recommended && (
                <button
                  type="button"
                  onClick={() => onStart(recommended.no)}
                  className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                >
                  おすすめから始める
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { ArrowRight, X } from "lucide-react";
import type { GentleQuiz } from "@/data/gentlePathData";
import { completeReview, completeStep, recordQuizAnswer, streakLabel, type CompleteResult } from "@/lib/habitEngine";

export interface LessonInput {
  /** レッスンなら stepId、おさらいなら null */
  stepId: string | null;
  title: string;
  emoji: string;
  card: string[];
  termNote: string;
  quizzes: GentleQuiz[];
}

/** 選択肢の並びを quiz.id から決定的にシャッフルする（正解の位置を毎回 0 番にしない） */
function orderFor(quiz: GentleQuiz): number[] {
  let h = 0;
  for (const c of quiz.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const idx = [0, 1, 2];
  for (let i = 2; i > 0; i--) {
    h = (h * 1103515245 + 12345) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

type Phase = { kind: "card" } | { kind: "quiz"; i: number } | { kind: "done" };

export function MicroLessonPlayer({ lesson, onExit }: { lesson: LessonInput; onExit: () => void }) {
  const hasCard = lesson.card.length > 0;
  const [phase, setPhase] = useState<Phase>(hasCard ? { kind: "card" } : { kind: "quiz", i: 0 });
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<CompleteResult | null>(null);
  const [gained, setGained] = useState(0);
  const [graduated, setGraduated] = useState(0);
  const total = lesson.quizzes.length;
  const stepNo = phase.kind === "card" ? 0 : phase.kind === "quiz" ? phase.i + 1 : total + 1;

  const answer = (quiz: GentleQuiz, optionIndex: number) => {
    if (picked !== null) return;
    setPicked(optionIndex);
    const ok = optionIndex === quiz.answer;
    const r = recordQuizAnswer(quiz.id, ok, lesson.stepId !== null);
    setGained((g) => g + r.xpGained);
    if (r.graduated) setGraduated((g) => g + 1);
  };

  const next = () => {
    if (phase.kind === "card") {
      setPhase({ kind: "quiz", i: 0 });
      return;
    }
    if (phase.kind === "quiz") {
      setPicked(null);
      if (phase.i + 1 < total) {
        setPhase({ kind: "quiz", i: phase.i + 1 });
        return;
      }
      const r = lesson.stepId ? completeStep(lesson.stepId) : completeReview();
      setResult(r);
      setGained((g) => g + r.xpGained);
      setPhase({ kind: "done" });
    }
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-5 min-w-0">
      <div className="flex items-center gap-3 mb-4">
        <button type="button" onClick={onExit} aria-label="レッスンをやめる" className="h-10 w-10 shrink-0 rounded-md border border-white/15 text-zinc-300 hover:bg-white/5 inline-flex items-center justify-center cursor-pointer">
          <X className="w-4 h-4" />
        </button>
        <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={total + 1} aria-valuenow={stepNo}>
          <div className="h-full bg-cyan-400 transition-[width] duration-300" style={{ width: `${(stepNo / (total + 1)) * 100}%` }} />
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-sv-0 p-5 sm:p-6 space-y-4">
        <p className="text-xs text-zinc-400 flex items-center gap-2">
          <span aria-hidden className="text-lg">{lesson.emoji}</span>
          <span className="truncate">{lesson.title}</span>
        </p>

        {phase.kind === "card" && (
          <>
            <ul className="space-y-3">
              {lesson.card.map((line) => (
                <li key={line} className="text-base leading-relaxed text-zinc-100">{line}</li>
              ))}
            </ul>
            <p className="text-xs leading-relaxed text-cyan-200/90 bg-cyan-400/10 border border-cyan-400/20 rounded-md px-3 py-2">{lesson.termNote}</p>
            <button type="button" onClick={next} className="w-full h-12 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-semibold inline-flex items-center justify-center gap-2 cursor-pointer">
              わかった！クイズへ <ArrowRight className="w-4 h-4" />
            </button>
          </>
        )}

        {phase.kind === "quiz" && (() => {
          const quiz = lesson.quizzes[phase.i];
          const order = orderFor(quiz);
          const ok = picked !== null && picked === quiz.answer;
          return (
            <>
              <p className="text-xs font-mono text-zinc-400">クイズ {phase.i + 1} / {total}</p>
              <h2 className="text-base font-semibold leading-relaxed text-zinc-50">{quiz.question}</h2>
              <div className="space-y-2">
                {order.map((oi) => {
                  const isPicked = picked === oi;
                  const isAnswer = quiz.answer === oi;
                  const cls =
                    picked === null
                      ? "border-white/15 hover:bg-white/5 text-zinc-100"
                      : isAnswer
                        ? "border-emerald-400/60 bg-emerald-400/10 text-emerald-100"
                        : isPicked
                          ? "border-amber-400/60 bg-amber-400/10 text-amber-100"
                          : "border-white/10 text-zinc-500";
                  return (
                    <button key={oi} type="button" disabled={picked !== null} onClick={() => answer(quiz, oi)} className={`w-full min-h-12 text-left px-4 py-3 rounded-md border text-sm leading-relaxed transition-colors duration-100 cursor-pointer disabled:cursor-default ${cls}`}>
                      {quiz.options[oi]}
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <div className="space-y-2" aria-live="polite">
                  <p className="text-sm font-semibold text-zinc-100">{ok ? "ナイス！その調子です 🎉" : "おしい！だいじょうぶ、あとで復習できます 🌱"}</p>
                  <dl className="space-y-2 text-sm leading-relaxed">
                    <div className="rounded-md bg-white/5 px-3 py-2"><dt className="font-semibold text-zinc-100">💥 何が起きる？</dt><dd className="text-zinc-300">{quiz.whatHappens}</dd></div>
                    <div className="rounded-md bg-white/5 px-3 py-2"><dt className="font-semibold text-zinc-100">🔍 なんで起きる？</dt><dd className="text-zinc-300">{quiz.whyItHappens}</dd></div>
                    <div className="rounded-md bg-white/5 px-3 py-2"><dt className="font-semibold text-zinc-100">🛡️ どう防ぐ？</dt><dd className="text-zinc-300">{quiz.howToPrevent}</dd></div>
                  </dl>
                  <button type="button" onClick={next} className="w-full h-12 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-semibold inline-flex items-center justify-center gap-2 cursor-pointer">
                    {phase.i + 1 < total ? "つぎへ" : "完了する"} <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          );
        })()}

        {phase.kind === "done" && result && (
          <div className="text-center space-y-3 py-2" aria-live="polite">
            <p className="text-4xl motion-safe:animate-bounce" aria-hidden>🎉</p>
            <h2 className="text-xl font-semibold text-zinc-50">今日の 3 分クリア！</h2>
            <p className="text-sm text-amber-300 font-semibold">{streakLabel(result.streak)}</p>
            <p className="font-mono text-sm text-cyan-300">+{gained} XP</p>
            {graduated > 0 && <p className="text-sm text-emerald-300">✨ {graduated} 問が「完全に身についた！」</p>}
            <button type="button" onClick={onExit} className="w-full h-12 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-semibold cursor-pointer">クエストパスに戻る</button>
          </div>
        )}
      </div>
    </div>
  );
}

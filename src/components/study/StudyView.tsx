"use client";

import { LessonVideoPlayer } from "@/components/video/LessonVideoPlayer";
import { getVideoForTarget } from "@/data/lessonVideos";
import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, X } from "lucide-react";
import { StudyCode, StudyModule, StudyQuestion } from "@/data/studyData";
import { StudySlideDeck } from "./StudySlideDeck";
import { CapstoneLab } from "@/components/study/CapstoneLab";
import { GlossaryText } from "@/components/scaffolding/GlossaryText";
import { ScaffoldingPilot } from "@/components/scaffolding/ScaffoldingPilot";

export interface StudyProgress {
  passed: boolean;
  attempts?: number;
}

interface StudyViewProps {
  def: StudyModule;
  progress: StudyProgress | undefined;
  onBackToMap: () => void;
  /** 理解度チェック（メインの 1 問）の答え合わせ結果 */
  onSubmit: (correct: boolean) => void;
  next: { label: string; run: () => void };
  /** この単元に対応する PR Audit 問題（無ければ total = 0） */
  relatedAudit?: { total: number; unsolved: number; firstId: string | null };
  onOpenAudit?: (auditId: string) => void;
  /** 卒業演習ハンズオンに合格したとき（学習履歴へ記録する） */
  onCapstonePass?: (score: number, max: number) => void;
}

const HINT_LABELS = ["着眼点", "確認手順", "結論のヒント"] as const;

function CodeBlock({ code, tone }: { code: StudyCode; tone: "bad" | "good" | "plain" }) {
  const bar = tone === "bad" ? "bg-rose-50 text-rose-800 border-rose-200" : tone === "good" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-50 text-[#0F172A] border-slate-200";
  return (
    <div className="rounded-md border border-slate-200 overflow-hidden">
      <div className={`px-3 py-1.5 text-xs font-semibold border-b ${bar}`}>{code.title}</div>
      <pre className="overflow-x-auto bg-[#0F172A] text-slate-100 text-xs leading-relaxed p-3 font-mono whitespace-pre">
        <code>{code.code}</code>
      </pre>
      <p className="px-3 py-2 text-xs leading-relaxed text-[#475569] bg-white"><GlossaryText text={code.note} /></p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="list-disc pl-5 space-y-1 text-sm leading-relaxed text-[#475569]">
      {items.map((t, i) => (
        <li key={i}><GlossaryText text={t} /></li>
      ))}
    </ul>
  );
}

/** 4 択 1 問。メイン問題は onSubmit で結果を親へ返す。追加クイズは親へ返さない */
function QuizCard({
  q,
  name,
  label,
  initiallyChecked,
  onSubmit,
}: {
  q: StudyQuestion;
  name: string;
  label: string;
  initiallyChecked?: boolean;
  onSubmit?: (correct: boolean) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(Boolean(initiallyChecked));
  const [hints, setHints] = useState(0);
  const correctIndex = q.options.findIndex((o) => o.isCorrect);
  const correct = selected !== null && selected === correctIndex;

  const submit = () => {
    if (selected === null) return;
    setChecked(true);
    onSubmit?.(selected === correctIndex);
  };
  const retry = () => {
    setSelected(null);
    setChecked(false);
  };

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-xs font-semibold text-[#2563EB]">{label}</div>
      <p className="text-sm leading-relaxed text-[#0F172A]">{q.prompt}</p>
      <div className="space-y-2">
        {q.options.map((opt, i) => {
          const isSel = selected === i;
          let tone = "border-slate-200 hover:bg-[#F8FAFC]";
          if (!checked && isSel) tone = "border-[#2563EB] bg-[#EFF6FF]";
          if (checked && opt.isCorrect) tone = "border-emerald-300 bg-emerald-50/50";
          if (checked && isSel && !opt.isCorrect) tone = "border-rose-300 bg-rose-50/50";
          return (
            <div key={i} className={`rounded-md border px-3 py-2.5 ${tone}`}>
              <label className={`flex items-start gap-3 ${checked ? "" : "cursor-pointer"}`}>
                <input type="radio" name={name} checked={isSel} disabled={checked} onChange={() => setSelected(i)} className="mt-1 accent-[#2563EB]" />
                <span className="text-sm text-[#0F172A] leading-relaxed">
                  <span className="font-mono text-xs text-[#64748B] mr-2">{String.fromCharCode(65 + i)}</span>
                  {opt.text}
                </span>
                {checked && opt.isCorrect && <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 ml-auto" />}
                {checked && isSel && !opt.isCorrect && <X className="w-4 h-4 text-rose-600 shrink-0 mt-0.5 ml-auto" />}
              </label>
              {checked && <p className="mt-2 pl-7 text-xs leading-relaxed text-[#475569]">{opt.reason}</p>}
            </div>
          );
        })}
      </div>
      {!checked ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={selected === null}
              className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
            >
              答え合わせ
            </button>
            {hints < 3 && (
              <button type="button" onClick={() => setHints((h) => h + 1)} className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer">
                ヒント{hints + 1}（{HINT_LABELS[hints]}）を見る
              </button>
            )}
          </div>
          {hints > 0 && (
            <div className="rounded-md bg-[#F8FAFC] px-4 py-3 space-y-2 text-xs text-[#475569]">
              {q.hints.slice(0, hints).map((h, i) => (
                <p key={i} className="whitespace-pre-line">
                  <span className="font-semibold text-[#0F172A]">ヒント{i + 1}（{HINT_LABELS[i]}）: </span>
                  {h}
                </p>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span className={`text-sm font-semibold ${correct || selected === null ? "text-emerald-700" : "text-rose-700"}`}>
            {selected === null ? "正解済みです" : correct ? "正解です" : "不正解です。全選択肢の理由を確認しましょう。"}
          </span>
          {!correct && selected !== null && (
            <button type="button" onClick={retry} className="h-8 px-3 rounded-md border border-slate-300 hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] cursor-pointer">
              もう一度選ぶ
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function StudyView({ def, progress, onBackToMap, onSubmit, next, relatedAudit, onOpenAudit, onCapstonePass }: StudyViewProps) {
  const passed = Boolean(progress?.passed);
  const [showAnswer, setShowAnswer] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const ex = def.exercise;
  const hasSlides = Boolean(def.slides?.length);
  // スライドがあるモジュールは、まずスライドで全体像をつかむ。無いモジュールは従来どおり記事のみ
  const [mode, setMode] = useState<"deck" | "article">(hasSlides ? "deck" : "article");

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <button type="button" onClick={onBackToMap} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer">
        <ArrowLeft className="w-3.5 h-3.5" />
        学習マップに戻る
      </button>

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
          <span className="font-mono">No.{String(def.no).padStart(2, "0")}</span>
          <span>{def.standard}</span>
          <span>目安 {def.minutes} 分</span>
          {passed && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">完了</span>}
        </div>
        <h1 className="text-xl font-bold text-[#0F172A]">{def.title}</h1>
        <ul className="space-y-1 text-sm leading-relaxed text-[#475569]">
          {def.concept.map((c, i) => (
            <li key={i} className="flex gap-2">
              <span className="font-mono text-xs text-[#2563EB] mt-0.5">{i + 1}</span>
              <span><GlossaryText text={c} /></span>
            </li>
          ))}
        </ul>
      </header>

      {(() => {
        const video = getVideoForTarget(def.id);
        return video ? <LessonVideoPlayer videoId={video.id} variant="collapsible" /> : null;
      })()}

      <ScaffoldingPilot id={def.id} part="hook" />

      {hasSlides && (
        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5" role="tablist" aria-label="学習スタイルの切り替え">
          {([["deck", "スライド解説"], ["article", "通常学習（記事・クイズ・演習）"]] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              onClick={() => setMode(k)}
              className={`h-8 px-3 rounded text-xs font-semibold cursor-pointer ${mode === k ? "bg-[#0F172A] text-white" : "text-[#475569] hover:bg-slate-50"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {hasSlides && mode === "deck" ? (
        <>
          <StudySlideDeck slides={def.slides!} onFinish={() => setMode("article")} finishLabel="理解度チェックへ（通常学習）" />
          <ScaffoldingPilot id={def.id} part="middle" />
        </>
      ) : (
      <>
      <div className="space-y-6 rounded-lg border border-slate-200 bg-white p-5">
        <Section title="なぜ事故は起きるのか（導入ストーリー）">
          <p className="text-sm leading-relaxed text-[#475569] whitespace-pre-line"><GlossaryText text={def.story} /></p>
        </Section>
        <Section title="頭の中の地図（Mental Model）">
          <Bullets items={def.mentalModel} />
        </Section>
        <Section title="攻撃が成立する条件">
          <Bullets items={def.attackConditions} />
        </Section>
        <Section title="典型的なアンチパターン">
          <CodeBlock code={def.antiPattern} tone="bad" />
        </Section>
        <Section title="安全な設計・実装パターン">
          <CodeBlock code={def.safePattern} tone="good" />
        </Section>
        <Section title="コードレビューのチェックリスト">
          <ul className="space-y-1.5 text-sm leading-relaxed text-[#475569]">
            {def.checklist.map((t, i) => (
              <li key={i} className="flex gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span><GlossaryText text={t} /></span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <ScaffoldingPilot id={def.id} part="middle" />

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#0F172A]">理解度チェック</h2>
        <QuizCard q={def.question} name={`study-${def.id}-main`} label="メイン問題（正解でモジュール完了）" initiallyChecked={false} onSubmit={onSubmit} />
        <button
          type="button"
          onClick={() => setQuizOpen((v) => !v)}
          aria-expanded={quizOpen}
          className="h-9 px-3 rounded-md border border-slate-200 hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
        >
          追加クイズ（復習用・{def.quiz.length}問）
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${quizOpen ? "rotate-180" : ""}`} />
        </button>
        {quizOpen &&
          def.quiz.map((q, i) => <QuizCard key={i} q={q} name={`study-${def.id}-extra-${i}`} label={`追加クイズ ${i + 1}`} />)}
      </div>

      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-[#0F172A]">ミニ演習: {ex.title}</h2>
        <p className="text-sm leading-relaxed text-[#475569] whitespace-pre-line"><GlossaryText text={ex.scenario} /></p>
        <CodeBlock code={ex.material} tone="plain" />
        <div>
          <div className="text-xs font-semibold text-[#0F172A] mb-1">課題</div>
          <ol className="list-decimal pl-5 space-y-1 text-sm leading-relaxed text-[#475569]">
            {ex.tasks.map((t, i) => (
              <li key={i}><GlossaryText text={t} /></li>
            ))}
          </ol>
        </div>
        <details className="rounded-md bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
          <summary className="cursor-pointer font-semibold text-[#0F172A]">ヒント</summary>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            {ex.hints.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </details>
        {!showAnswer ? (
          <button
            type="button"
            onClick={() => setShowAnswer(true)}
            className="h-9 px-3 rounded-md border border-slate-300 hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] cursor-pointer"
          >
            まず自分で考えてから、模範解答の要点を見る
          </button>
        ) : (
          <div className="rounded-md border border-emerald-200 bg-emerald-50/40 px-4 py-3">
            <div className="text-xs font-semibold text-emerald-800 mb-1">模範解答の要点</div>
            <Bullets items={ex.expected} />
          </div>
        )}
      </section>

      <section className="space-y-2 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-semibold text-[#0F172A]">実務でなぜ重要か</h3>
        <p className="text-sm leading-relaxed text-[#475569]"><GlossaryText text={def.importance} /></p>
        <p className="text-xs text-[#64748B]">直結するモジュール: {def.leadsTo.join(" / ")}</p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {passed && (
            <button
              type="button"
              onClick={next.run}
              className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {next.label}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button type="button" onClick={onBackToMap} className="text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer">
            学習マップに戻る
          </button>
        </div>
      </section>
      </>
      )}

      {def.id === "s30" && <CapstoneLab onPass={onCapstonePass} />}

      <ScaffoldingPilot id={def.id} part="bridge" />

      {relatedAudit && relatedAudit.total > 0 && relatedAudit.firstId && onOpenAudit && (
        <section className="rounded-lg border border-[#2563EB]/30 bg-blue-50/40 px-5 py-4 flex flex-wrap items-center justify-between gap-3" aria-label="対応する PR Audit">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-[#0F172A]">この単元の対応 PR Audit 問題に挑戦する</h2>
            <p className="text-xs text-[#475569]">
              対応する問題は {relatedAudit.total} 問（未解答 {relatedAudit.unsolved} 問）。学んだ内容を、実コードのレビューで確かめましょう。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAudit(relatedAudit.firstId!)}
            className="h-9 px-4 rounded-md bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {relatedAudit.unsolved > 0 ? "未解答の問題へ" : "もう一度挑戦する"}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { DIFFICULTY_LABEL, EVENT_CHALLENGES, type EventChallenge } from "@/data/eventChallengesData";
import { awardEventBadge, useEventBadges } from "@/lib/eventProgress";
import { orderFor } from "@/lib/shuffle";

const DIFF_TONE: Record<string, string> = {
  beginner: "bg-emerald-400/15 text-emerald-300",
  intermediate: "bg-amber-400/15 text-amber-300",
  advanced: "bg-rose-400/15 text-rose-300",
};

export function EventView() {
  const badges = useEventBadges();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = EVENT_CHALLENGES.find((e) => e.id === openId) ?? null;
  const [latest, ...archive] = EVENT_CHALLENGES;

  if (open) return <EventPlayer key={open.id} ev={open} onExit={() => setOpenId(null)} />;

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-sv-0 text-zinc-100">
      <div className="mx-auto w-full max-w-3xl px-4 py-6 space-y-8 min-w-0">
        <header className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">イベント</h1>
          <p className="text-sm text-zinc-400">運営からの定期チャレンジ。全問正解でイベント限定バッジがもらえます（マイページにも表示されます）。</p>
        </header>

        {latest && (
          <section aria-label="開催中のスペシャルイベント" className="rounded-2xl border border-cyan-400/40 bg-gradient-to-br from-cyan-400/10 to-transparent p-5 sm:p-6 space-y-3" data-testid="event-latest">
            <p className="text-xs font-semibold text-cyan-300">🔥 開催中のスペシャルイベント</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-zinc-300">{latest.roundLabel}</span>
              <span className={`rounded-full px-2 py-0.5 font-medium ${DIFF_TONE[latest.difficulty]}`}>{DIFFICULTY_LABEL[latest.difficulty]}</span>
              <span className="text-zinc-400">約{latest.estimatedMinutes}分・{latest.questions.length}問</span>
            </div>
            <h2 className="text-lg font-semibold leading-snug">{latest.title}</h2>
            <p className="text-sm text-zinc-300 leading-relaxed">{latest.scenario}</p>
            <p className="text-xs text-zinc-400">🏅 限定バッジ：{latest.badgeTitle}{badges[latest.id] ? "（獲得済み）" : ""}</p>
            <button type="button" onClick={() => setOpenId(latest.id)} className="h-11 px-5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
              {badges[latest.id] ? "もう一度挑戦する" : "挑戦する"} <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        )}

        <section aria-label="過去のイベントアーカイブ" className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-200">📜 過去のイベントアーカイブ（いつでも挑戦可能）</h2>
          {archive.length === 0 && <p className="text-xs text-zinc-500">まだ過去のイベントはありません。</p>}
          <ul className="space-y-3">
            {archive.map((e) => (
              <li key={e.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 flex flex-col sm:flex-row sm:items-center gap-3" data-testid={`event-${e.id}`}>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-zinc-400">{e.roundLabel}</span>
                    <span className={`rounded-full px-2 py-0.5 font-medium ${DIFF_TONE[e.difficulty]}`}>{DIFFICULTY_LABEL[e.difficulty]}</span>
                    <span className="text-zinc-500">約{e.estimatedMinutes}分</span>
                    {badges[e.id] && <span className="text-emerald-300 inline-flex items-center gap-1"><Check className="w-3 h-3" />バッジ獲得済み</span>}
                  </div>
                  <p className="text-sm font-medium leading-snug">{e.title}</p>
                </div>
                <button type="button" onClick={() => setOpenId(e.id)} className="h-10 px-4 shrink-0 rounded-md border border-white/20 hover:bg-white/5 text-sm cursor-pointer">
                  挑戦する
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function EventPlayer({ ev, onExit }: { ev: EventChallenge; onExit: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const [newBadge, setNewBadge] = useState(false);
  const total = ev.questions.length;
  const quiz = ev.questions[i];

  const pick = (oi: number) => {
    if (picked !== null) return;
    setPicked(oi);
    if (oi === quiz.answer) setCorrect((c) => c + 1);
  };
  const next = () => {
    if (i + 1 < total) {
      setI(i + 1);
      setPicked(null);
      return;
    }
    if (correct === total && awardEventBadge(ev.id, ev.badgeTitle, ev.roundLabel)) setNewBadge(true);
    setFinished(true);
  };
  const retry = () => {
    setI(0);
    setPicked(null);
    setCorrect(0);
    setFinished(false);
    setNewBadge(false);
  };

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-sv-0 text-zinc-100">
      <div className="mx-auto w-full max-w-2xl px-4 py-5 space-y-4 min-w-0">
        <button type="button" onClick={onExit} className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer">
          <ArrowLeft className="w-3.5 h-3.5" />イベント一覧に戻る
        </button>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
          <p className="text-xs text-zinc-400">{ev.roundLabel}・{DIFFICULTY_LABEL[ev.difficulty]}</p>
          <h1 className="text-lg font-semibold leading-snug">{ev.title}</h1>
          <p className="text-sm text-zinc-300 leading-relaxed">{ev.scenario}</p>
          <div>
            <p className="text-xs text-zinc-400 mb-1">{ev.snippetLabel}</p>
            <pre className="overflow-x-auto rounded-md bg-black/50 p-3 text-xs leading-relaxed text-zinc-200 dark-scroll"><code>{ev.codeOrLogSnippet}</code></pre>
          </div>
        </div>

        {!finished ? (
          <div className="rounded-2xl border border-white/10 bg-sv-0 p-5 space-y-3">
            <p className="text-xs font-mono text-zinc-400">問題 {i + 1} / {total}</p>
            <h2 className="text-base font-semibold leading-relaxed">{quiz.question}</h2>
            <div className="space-y-2">
              {orderFor(quiz.id).map((oi) => {
                const cls =
                  picked === null
                    ? "border-white/15 hover:bg-white/5"
                    : oi === quiz.answer
                      ? "border-emerald-400/60 bg-emerald-400/10 text-emerald-100"
                      : picked === oi
                        ? "border-amber-400/60 bg-amber-400/10 text-amber-100"
                        : "border-white/10 text-zinc-500";
                return (
                  <button key={oi} type="button" disabled={picked !== null} onClick={() => pick(oi)} className={`w-full min-h-12 text-left px-4 py-3 rounded-md border text-sm leading-relaxed cursor-pointer disabled:cursor-default ${cls}`}>
                    {quiz.options[oi]}
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <div className="space-y-2" aria-live="polite">
                <p className="text-sm font-semibold">{picked === quiz.answer ? "ナイス！その調子です 🎉" : "おしい！解説を読んで、次に活かしましょう 🌱"}</p>
                <dl className="space-y-2 text-sm leading-relaxed">
                  <div className="rounded-md bg-white/5 px-3 py-2"><dt className="font-semibold">💥 何が起きる？</dt><dd className="text-zinc-300">{quiz.whatHappens}</dd></div>
                  <div className="rounded-md bg-white/5 px-3 py-2"><dt className="font-semibold">🔍 なんで起きる？</dt><dd className="text-zinc-300">{quiz.whyItHappens}</dd></div>
                  <div className="rounded-md bg-white/5 px-3 py-2"><dt className="font-semibold">🛡️ どう防ぐ？</dt><dd className="text-zinc-300">{quiz.howToPrevent}</dd></div>
                </dl>
                <button type="button" onClick={next} className="w-full h-12 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-semibold inline-flex items-center justify-center gap-2 cursor-pointer">
                  {i + 1 < total ? "つぎへ" : "結果を見る"} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-sv-0 p-6 text-center space-y-3" aria-live="polite" data-testid="event-result">
            <p className="text-4xl" aria-hidden>{correct === total ? "🏅" : "💪"}</p>
            <h2 className="text-lg font-semibold">{correct} / {total} 問正解</h2>
            {correct === total ? (
              <p className="text-sm text-emerald-300">{newBadge ? "限定バッジを獲得しました：" : "全問クリア！（獲得済みバッジ）："}{ev.badgeTitle}</p>
            ) : (
              <p className="text-sm text-zinc-300">全問正解でバッジが獲得できます。解説を読んで、もう一度挑戦しましょう。</p>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {correct !== total && <button type="button" onClick={retry} className="h-11 px-5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-sm font-semibold cursor-pointer">もう一度挑戦</button>}
              <button type="button" onClick={onExit} className="h-11 px-5 rounded-md border border-white/20 hover:bg-white/5 text-sm cursor-pointer">イベント一覧へ</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

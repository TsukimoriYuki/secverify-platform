"use client";

import { useMemo, useState } from "react";
import { Check, Lock } from "lucide-react";
import { ALL_QUIZZES, ALL_STEPS, PATH_NODES, PHASES, type BossNode, type PathNode } from "@/data/gentlePathData";
import { displayStreak, isDailyDone, isUnlocked, REVENGE_MAX_SHOWN, streakLabel, unlockSteps, useHabit } from "@/lib/habitEngine";
import { useLevelResult } from "@/lib/levelCheck";
import { MicroLessonPlayer, type LessonInput } from "@/components/path/MicroLessonPlayer";
import type { ViewTab } from "@/types/platform";

interface Props {
  onOpenTab: (tab: ViewTab) => void;
  onOpenAudit: (id: string) => void;
  onOpenStudy: (id: string) => void;
}

const NODE_IDS = PATH_NODES.map((n) => n.id);
const LESSON_IDS = new Set(PATH_NODES.filter((n) => n.kind === "lesson").map((n) => n.id));
const OFFSETS = ["translate-x-0", "sm:translate-x-10 translate-x-4", "translate-x-0", "sm:-translate-x-10 -translate-x-4"];

export function QuestPathView({ onOpenTab, onOpenAudit, onOpenStudy }: Props) {
  const habit = useHabit();
  const level = useLevelResult();
  const [lesson, setLesson] = useState<LessonInput | null>(null);
  const streak = displayStreak(habit);
  const dailyDone = isDailyDone(habit);

  const reviewQuizzes = useMemo(
    () => habit.revengeQueue.map((r) => ALL_QUIZZES[r.quizId]).filter(Boolean).slice(0, REVENGE_MAX_SHOWN),
    [habit.revengeQueue]
  );
  const nextId = PATH_NODES.find(
    (n) => n.kind === "lesson" && !habit.completedStepIds.includes(n.id) && isUnlocked(habit, n.id, NODE_IDS, LESSON_IDS)
  )?.id;

  if (lesson) return <MicroLessonPlayer lesson={lesson} onExit={() => setLesson(null)} />;

  const startLesson = (stepId: string) => {
    const s = ALL_STEPS[stepId];
    if (!s) return;
    setLesson({ stepId, title: s.title, emoji: s.emoji, card: s.card, termNote: s.termNote, quizzes: s.quizzes });
  };
  const startReview = () => {
    if (reviewQuizzes.length === 0) return;
    setLesson({ stepId: null, title: "今日の 3 分おさらい", emoji: "🔁", card: [], termNote: "", quizzes: reviewQuizzes });
  };
  const openBoss = (b: BossNode) => {
    const t = b.target;
    if (t.kind === "sandbox") onOpenTab("sandbox");
    else if (t.kind === "audit") onOpenAudit(t.ids[0]);
    else if (t.kind === "study") onOpenStudy(t.id);
    else onOpenTab(t.tab);
  };
  const skipAll = () => unlockSteps(NODE_IDS);

  const canSkip = !habit.unlockedStepIds.includes("p1u8s3");

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 min-w-0">
      <section aria-label="今日の進捗" className="grid grid-cols-3 gap-2 mb-4">
        <div className="rounded-lg border border-white/10 bg-sv-0 p-3 text-center min-w-0">
          <p className="text-[11px] text-zinc-400">連続ストリーク</p>
          <p className="mt-1 text-sm font-semibold text-amber-300 break-words" data-testid="streak">{streakLabel(streak)}</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-sv-0 p-3 text-center min-w-0">
          <p className="text-[11px] text-zinc-400">今日の 3 分</p>
          <p className={`mt-1 text-sm font-semibold ${dailyDone ? "text-emerald-300" : "text-zinc-200"}`} data-testid="daily">{dailyDone ? "✅ クリア！" : "0 / 1 ステップ"}</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-sv-0 p-3 text-center min-w-0">
          <p className="text-[11px] text-zinc-400">経験値</p>
          <p className="mt-1 text-sm font-semibold font-mono text-cyan-300" data-testid="xp">{habit.xp} XP</p>
        </div>
      </section>

      <button
        type="button"
        onClick={startReview}
        disabled={reviewQuizzes.length === 0}
        data-testid="review-btn"
        className="w-full min-h-12 mb-4 rounded-lg border border-white/15 bg-sv-0 px-4 py-3 text-left text-sm disabled:opacity-60 enabled:hover:bg-white/5 enabled:border-amber-400/40 cursor-pointer disabled:cursor-default"
      >
        <span className="font-semibold text-zinc-100">🔁 今日の 3 分おさらい</span>
        <span className="block text-xs text-zinc-400 mt-0.5">
          {habit.revengeQueue.length > 0 ? `弱点おさらい（残り ${habit.revengeQueue.length} 問）— タップで即スタート` : "間違えた問題がここに溜まります。今は 0 問です"}
        </span>
      </button>

      {canSkip && (
        <button type="button" onClick={skipAll} className="mb-2 w-full min-h-11 rounded-md border border-white/15 px-3 py-2 text-xs text-zinc-300 hover:bg-white/5 cursor-pointer">
          {level && level.level >= 2 ? `レベル診断（Lv.${level.level}）の結果で、Phase 0〜1 をまとめて解放する` : "すでに基礎がある人向け：Phase 0〜1 をスキップ"}
        </button>
      )}

      <ol className="mt-4 overflow-x-clip">
        {PATH_NODES.map((n, i) => {
          const prev = PATH_NODES[i - 1];
          const newPhase = !prev || prev.phase !== n.phase;
          const prevPhase = PHASES.find((p) => p.phase === (prev?.phase ?? -1));
          return (
            <li key={n.id} className="list-none">
              {newPhase && prevPhase && (
                <div className="my-6 text-center text-xs text-emerald-300 border-y border-emerald-400/20 py-2" data-testid={`milestone-${prevPhase.phase}`}>
                  🏁 Phase {prevPhase.phase} 完了 →「{prevPhase.levelLabel}」
                </div>
              )}
              {newPhase && (
                <h2 className="mt-4 mb-3 text-sm font-semibold text-zinc-200">
                  Phase {n.phase}：{PHASES.find((p) => p.phase === n.phase)?.title}
                </h2>
              )}
              <NodeButton
                node={n}
                offset={OFFSETS[i % OFFSETS.length]}
                done={habit.completedStepIds.includes(n.id)}
                unlocked={isUnlocked(habit, n.id, NODE_IDS, LESSON_IDS)}
                isNext={n.id === nextId}
                onLesson={() => startLesson(n.id)}
                onBoss={(b) => openBoss(b)}
              />
            </li>
          );
        })}
        <li className="list-none my-6 text-center text-xs text-emerald-300 border-y border-emerald-400/20 py-2">
          🎓 全 Phase 完了 →「{PHASES[PHASES.length - 1].levelLabel}」
        </li>
      </ol>
    </div>
  );
}

function NodeButton({ node, offset, done, unlocked, isNext, onLesson, onBoss }: {
  node: PathNode;
  offset: string;
  done: boolean;
  unlocked: boolean;
  isNext: boolean;
  onLesson: () => void;
  onBoss: (b: BossNode) => void;
}) {
  const isBoss = node.kind === "boss";
  const size = isBoss ? "h-20 w-20 text-3xl" : "h-16 w-16 text-2xl";
  const tone = !unlocked
    ? "bg-zinc-800 text-zinc-500 border-zinc-700"
    : done
      ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60"
      : isBoss
        ? "bg-amber-400/15 text-amber-100 border-amber-400/60"
        : "bg-cyan-400 text-zinc-950 border-cyan-200";
  return (
    <div className={`flex flex-col items-center py-2 ${offset}`}>
      <div className="relative">
        {isNext && <span aria-hidden className="absolute inset-0 rounded-full bg-cyan-400/40 motion-safe:animate-ping" />}
        <button
          type="button"
          disabled={!unlocked}
          data-node={node.id}
          data-state={!unlocked ? "locked" : done ? "done" : isNext ? "next" : "open"}
          aria-label={`${node.title}${!unlocked ? "（ロック中）" : done ? "（完了）" : isNext ? "（次はここ）" : ""}`}
          onClick={() => (node.kind === "lesson" ? onLesson() : onBoss(node))}
          className={`relative ${size} rounded-full border-2 inline-flex items-center justify-center shadow-lg transition-transform duration-100 enabled:active:scale-95 cursor-pointer disabled:cursor-not-allowed ${tone}`}
        >
          {!unlocked ? <Lock className="w-6 h-6" /> : done ? <Check className="w-7 h-7" /> : <span aria-hidden>{node.emoji}</span>}
        </button>
      </div>
      <p className="mt-2 max-w-[13rem] text-center text-xs font-medium text-zinc-200 leading-snug">{node.title}</p>
      {isBoss && unlocked && <p className="mt-0.5 max-w-[13rem] text-center text-[11px] text-zinc-400 leading-snug">{node.description}</p>}
      {isNext && <p className="mt-1 text-[11px] font-semibold text-cyan-300">▶ 次はここ（約 3 分）</p>}
    </div>
  );
}

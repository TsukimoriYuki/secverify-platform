"use client";

import { useMemo, useState } from "react";
import { Check, Lock } from "lucide-react";
import { ALL_QUIZZES, ALL_STEPS, GENTLE_UNITS, PATH_NODES, PHASES, type BossNode, type PathNode } from "@/data/gentlePathData";
import { ALL_MODULES, ROADMAP_PHASES, type ModuleTarget, type RoadmapModule } from "@/data/roadmapData";
import { displayStreak, isDailyDone, isUnlocked, REVENGE_MAX_SHOWN, streakLabel, unlockSteps, useHabit } from "@/lib/habitEngine";
import { LEVELS, clearLevelResult, loadLevelResult, saveLevelResult, useLevelResult } from "@/lib/levelCheck";
import { GraduationSection } from "@/components/RoadmapView";
import { LevelCheckModal } from "@/components/study/LevelCheckModal";
import { MicroLessonPlayer, type LessonInput } from "@/components/path/MicroLessonPlayer";
import type { PracticeSub } from "@/types/platform";

interface Props {
  /** モジュール番号 → 完了しているか（既存スライド・実験器・ステージ等の完了状態） */
  doneByNo: Record<number, boolean>;
  onOpenModule: (target: ModuleTarget) => void;
  onOpenPractice: (sub: PracticeSub) => void;
  onOpenAudit: (id: string) => void;
  /** 値が増えるたびにレベル診断を開く（マイページ等から） */
  levelCheckSignal?: number;
}

const NODE_IDS = PATH_NODES.map((n) => n.id);
const LESSON_IDS = new Set(PATH_NODES.filter((n) => n.kind === "lesson").map((n) => n.id));
const OFFSETS = ["translate-x-0", "sm:translate-x-10 translate-x-4", "translate-x-0", "sm:-translate-x-10 -translate-x-4"];

/** 3 分ステップのユニット → 対応する本格講座（roadmapData のモジュール番号） */
const DEEP_DIVE: Record<string, number[]> = {
  p0u1: [0, 1, 2],
  p0u2: [8, 1],
  p0u3: [4, 13],
  p0u4: [6],
  p1u5: [9],
  p1u6: [10, 6],
  p1u7: [11],
  p1u8: [12, 20, 17],
};

const moduleByNo = (no: number) => ALL_MODULES.find((m) => m.no === no);

function deepLabel(m: RoadmapModule): string {
  const k = m.target?.kind;
  const min = m.minutes ? `・約${m.minutes}分` : "";
  if (k === "study") return `📖 じっくり解説スライドで深掘り：${m.title}（任意${min}）`;
  if (k === "foundation") return `🧪 実験器で深掘り：${m.title}（任意${min}）`;
  if (k === "stage") return `🛠 ハンズオンで深掘り：${m.title}（任意${min}）`;
  return `📖 深掘り：${m.title}（任意${min}）`;
}

export function UnifiedLearnView({ doneByNo, onOpenModule, onOpenPractice, onOpenAudit, levelCheckSignal = 0 }: Props) {
  const habit = useHabit();
  const level = useLevelResult();
  const [lesson, setLesson] = useState<LessonInput | null>(null);
  const [levelOpen, setLevelOpen] = useState(false);
  const [seenSignal, setSeenSignal] = useState(levelCheckSignal);
  if (levelCheckSignal !== seenSignal) {
    setSeenSignal(levelCheckSignal);
    if (levelCheckSignal > 0) setLevelOpen(true);
  }

  const streak = displayStreak(habit);
  const dailyDone = isDailyDone(habit);
  const reviewQuizzes = useMemo(
    () => habit.revengeQueue.map((r) => ALL_QUIZZES[r.quizId]).filter(Boolean).slice(0, REVENGE_MAX_SHOWN),
    [habit.revengeQueue]
  );
  const nextId = PATH_NODES.find(
    (n) => n.kind === "lesson" && !habit.completedStepIds.includes(n.id) && isUnlocked(habit, n.id, NODE_IDS, LESSON_IDS)
  )?.id;
  const canUnlock = !habit.unlockedStepIds.includes("p1u8s3");

  if (lesson) return <MicroLessonPlayer lesson={lesson} onExit={() => setLesson(null)} />;

  const startLesson = (stepId: string) => {
    const s = ALL_STEPS[stepId];
    if (s) setLesson({ stepId, title: s.title, emoji: s.emoji, card: s.card, termNote: s.termNote, quizzes: s.quizzes });
  };
  const startReview = () => {
    if (reviewQuizzes.length > 0) setLesson({ stepId: null, title: "今日の 3 分おさらい", emoji: "🔁", card: [], termNote: "", quizzes: reviewQuizzes });
  };
  const openBoss = (b: BossNode) => {
    const t = b.target;
    if (t.kind === "sandbox") onOpenPractice("lab");
    else if (t.kind === "audit") onOpenAudit(t.ids[0]);
    else if (t.kind === "study") onOpenModule({ kind: "study", id: t.id });
    else onOpenPractice("incident");
  };
  const jump = (id: number) => {
    const el = document.getElementById(`learn-phase-${id}`);
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };
  const unlockBasics = () => unlockSteps(NODE_IDS);
  const recommended = level ? ALL_MODULES.find((m) => m.no === level.recommendedNo) : undefined;

  return (
    <div className="min-h-[calc(100vh-3rem)] bg-sv-0 text-zinc-100">
      <div className="mx-auto w-full max-w-2xl px-4 py-5 min-w-0">
        {/* ---- 上部コントロールバー ---- */}
        <section aria-label="継続エンジン" className="grid grid-cols-3 gap-2 mb-3">
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-center min-w-0">
            <p className="text-[11px] text-zinc-400">連続ストリーク</p>
            <p className="mt-1 text-sm font-semibold text-amber-300 break-words" data-testid="streak">{streakLabel(streak)}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-center min-w-0">
            <p className="text-[11px] text-zinc-400">今日の 3 分</p>
            <p className={`mt-1 text-sm font-semibold ${dailyDone ? "text-emerald-300" : "text-zinc-200"}`} data-testid="daily">{dailyDone ? "✅ クリア！" : "0 / 1 ステップ"}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-center min-w-0">
            <p className="text-[11px] text-zinc-400">経験値</p>
            <p className="mt-1 text-sm font-semibold font-mono text-cyan-300" data-testid="xp">{habit.xp} XP</p>
          </div>
        </section>

        <button type="button" onClick={startReview} disabled={reviewQuizzes.length === 0} data-testid="review-btn"
          className="w-full min-h-12 mb-3 rounded-lg border border-white/15 bg-white/[0.03] px-4 py-3 text-left text-sm disabled:opacity-60 enabled:hover:bg-white/5 enabled:border-amber-400/40 cursor-pointer disabled:cursor-default">
          <span className="font-semibold">🔁 今日の 3 分おさらい</span>
          <span className="block text-xs text-zinc-400 mt-0.5">
            {habit.revengeQueue.length > 0 ? `弱点おさらい（残り ${habit.revengeQueue.length} 問）— タップで即スタート` : "間違えた問題がここに溜まります。今は 0 問です"}
          </span>
        </button>

        <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 mb-4 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setLevelOpen(true)} data-testid="level-btn" className="min-h-10 px-3 rounded-md border border-white/20 text-xs font-semibold hover:bg-white/5 cursor-pointer">
              🧭 レベル診断を受ける（約 3 分）
            </button>
            {level && (
              <>
                <span className="text-xs text-zinc-300">診断結果：{LEVELS[level.level].label}（{level.score}/{level.total}）</span>
                <button type="button" onClick={() => clearLevelResult()} className="text-[11px] text-zinc-500 hover:text-zinc-200 cursor-pointer">結果を消す</button>
              </>
            )}
          </div>
          {canUnlock && (
            <button type="button" onClick={unlockBasics} data-testid="skip-btn" className="w-full min-h-10 rounded-md border border-cyan-400/40 px-3 py-2 text-xs text-cyan-200 hover:bg-cyan-400/10 cursor-pointer">
              {level && level.level >= 2 ? `診断（Lv.${level.level}）の結果で、Phase 0〜1 をまとめて解放する` : "すでに基礎がある人向け：Phase 0〜1 をスキップ（全ノードを解放）"}
            </button>
          )}
          <div className="flex flex-wrap gap-1.5" aria-label="Phase クイックジャンプ">
            {ROADMAP_PHASES.map((p) => (
              <button key={p.id} type="button" onClick={() => jump(p.id)} data-testid={`jump-${p.id}`} className="h-8 px-3 rounded-full border border-white/15 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer">
                Phase {p.id}
              </button>
            ))}
          </div>
          {recommended?.target && (
            <button type="button" onClick={() => onOpenModule(recommended.target as ModuleTarget)} className="text-xs text-cyan-300 hover:underline cursor-pointer">
              おすすめの開始位置：{String(recommended.no).padStart(2, "0")}. {recommended.title} を開く
            </button>
          )}
        </div>

        {/* ---- Phase 0〜5 の統合ロードマップ ---- */}
        {ROADMAP_PHASES.map((rp) => {
          const info = PHASES.find((p) => p.phase === rp.id);
          const nodes = PATH_NODES.filter((n) => n.phase === rp.id);
          const gentle = rp.id <= 1;
          const available = rp.modules.filter((m) => m.target);
          const modDone = available.filter((m) => doneByNo[m.no]).length;
          const lessons = nodes.filter((n) => n.kind === "lesson");
          const lessonDone = lessons.filter((n) => habit.completedStepIds.includes(n.id)).length;
          const complete = modDone === available.length && lessonDone === lessons.length;
          return (
            <section key={rp.id} id={`learn-phase-${rp.id}`} className="scroll-mt-16 mt-8" aria-label={rp.name}>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <h2 className="text-sm font-semibold">{rp.name.replace("　", " ")}</h2>
                <p className="mt-1 text-xs text-zinc-400 leading-relaxed">{rp.goal}</p>
                <p className="mt-2 text-xs font-mono text-zinc-300" data-testid={`phase-progress-${rp.id}`}>
                  {lessons.length > 0 ? `3 分ステップ ${lessonDone}/${lessons.length}・` : ""}講座 {modDone}/{available.length}
                </p>
                {info && (
                  <p className={`mt-1 text-xs ${complete ? "text-emerald-300" : "text-zinc-500"}`}>
                    {complete ? "🏁 Phase 完了 →" : "この Phase を終えると →"}「{info.levelLabel}」
                  </p>
                )}
              </div>

              {gentle && (
                <ol className="mt-2 overflow-x-clip">
                  {nodes.map((n, i) => {
                    const firstOfUnit = n.kind === "lesson" && (i === 0 || nodes[i - 1].kind !== "lesson" || (nodes[i - 1] as { unitId?: string }).unitId !== n.unitId);
                    const unit = n.kind === "lesson" ? GENTLE_UNITS.find((u) => u.id === n.unitId) : undefined;
                    return (
                      <li key={n.id} className="list-none">
                        {firstOfUnit && unit && (
                          <div className="mt-5 mb-1 text-center">
                            <p className="text-xs font-semibold text-zinc-200">ユニット {unit.no}：{unit.title}</p>
                            <div className="mt-2 flex flex-col items-center gap-1.5" data-testid={`deep-${unit.id}`}>
                              {(DEEP_DIVE[unit.id] ?? []).map((no) => {
                                const m = moduleByNo(no);
                                if (!m?.target) return null;
                                return (
                                  <button key={no} type="button" onClick={() => onOpenModule(m.target as ModuleTarget)}
                                    className="max-w-full min-h-9 px-3 py-1.5 rounded-full border border-white/15 text-[11px] leading-snug text-zinc-300 hover:bg-white/10 cursor-pointer text-left">
                                    {deepLabel(m)}{doneByNo[no] ? " ✔" : ""}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <NodeButton
                          node={n}
                          offset={OFFSETS[i % OFFSETS.length]}
                          done={habit.completedStepIds.includes(n.id)}
                          unlocked={isUnlocked(habit, n.id, NODE_IDS, LESSON_IDS)}
                          isNext={n.id === nextId}
                          onLesson={() => startLesson(n.id)}
                          onBoss={openBoss}
                        />
                      </li>
                    );
                  })}
                </ol>
              )}

              {/* 講座モジュール（Phase 0〜1 では「全講座」として折りたたみ、Phase 2〜5 では本編のステップ） */}
              {gentle ? (
                <details className="mt-4 rounded-lg border border-white/10" data-testid={`modules-${rp.id}`}>
                  <summary className="cursor-pointer px-3 py-2.5 text-xs font-semibold text-zinc-200">📚 この Phase の全講座を一覧で見る（{available.length}）</summary>
                  <ModuleList modules={rp.modules} doneByNo={doneByNo} onOpenModule={onOpenModule} />
                </details>
              ) : (
                <div className="mt-3" data-testid={`modules-${rp.id}`}>
                  <ModuleList modules={rp.modules} doneByNo={doneByNo} onOpenModule={onOpenModule} />
                  <div className="mt-2 overflow-x-clip">
                    {nodes.map((n, i) => (
                      <NodeButton key={n.id} node={n} offset={OFFSETS[i % OFFSETS.length]} done={false} unlocked isNext={false} onLesson={() => {}} onBoss={openBoss} />
                    ))}
                  </div>
                </div>
              )}
            </section>
          );
        })}
        <p className="mt-8 text-center text-xs text-emerald-300 border-y border-emerald-400/20 py-2">🎓 全 Phase 完了 →「{PHASES[PHASES.length - 1].levelLabel}」</p>
      </div>

      <div className="mx-auto w-full max-w-2xl px-4 pb-10">
        <div className="rounded-xl bg-white px-5 pb-8">
          <GraduationSection />
        </div>
      </div>

      {levelOpen && (
        <LevelCheckModal
          onClose={() => {
            setLevelOpen(false);
            loadLevelResult();
          }}
          onComplete={(r) => saveLevelResult(r)}
          onStart={(no) => {
            const target = ALL_MODULES.find((m) => m.no === no)?.target;
            setLevelOpen(false);
            if (target) onOpenModule(target);
          }}
        />
      )}
    </div>
  );
}

function ModuleList({ modules, doneByNo, onOpenModule }: { modules: RoadmapModule[]; doneByNo: Record<number, boolean>; onOpenModule: (t: ModuleTarget) => void }) {
  return (
    <ul className="divide-y divide-white/5">
      {modules.map((m) => {
        const clickable = Boolean(m.target);
        const done = clickable && doneByNo[m.no];
        return (
          <li key={m.no}>
            <button type="button" disabled={!clickable} onClick={() => m.target && onOpenModule(m.target)} data-module={m.no}
              className="w-full min-h-12 text-left px-3 py-2.5 flex items-center gap-3 enabled:hover:bg-white/5 cursor-pointer disabled:cursor-default">
              <span className="font-mono text-xs tabular-nums w-6 shrink-0 text-zinc-500">{String(m.no).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm ${clickable ? "text-zinc-100" : "text-zinc-500"}`}>{m.title}</span>
                <span className="block text-[11px] text-zinc-500 truncate">{m.standard}</span>
              </span>
              <span className="shrink-0 text-xs">
                {done ? <span className="inline-flex items-center gap-1 text-emerald-300"><Check className="w-3.5 h-3.5" />完了</span>
                  : clickable ? <span className="text-cyan-300">{m.minutes ? `約${m.minutes}分` : "開く"}</span>
                  : <span className="text-zinc-600">公開予定</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function NodeButton({ node, offset, done, unlocked, isNext, onLesson, onBoss }: {
  node: PathNode; offset: string; done: boolean; unlocked: boolean; isNext: boolean; onLesson: () => void; onBoss: (b: BossNode) => void;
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
        <button type="button" disabled={!unlocked} data-node={node.id}
          data-state={!unlocked ? "locked" : done ? "done" : isNext ? "next" : "open"}
          aria-label={`${node.title}${!unlocked ? "（ロック中）" : done ? "（完了）" : isNext ? "（次はここ）" : ""}`}
          onClick={() => (node.kind === "lesson" ? onLesson() : onBoss(node))}
          className={`relative ${size} rounded-full border-2 inline-flex items-center justify-center shadow-lg transition-transform duration-100 enabled:active:scale-95 cursor-pointer disabled:cursor-not-allowed ${tone}`}>
          {!unlocked ? <Lock className="w-6 h-6" /> : done ? <Check className="w-7 h-7" /> : <span aria-hidden>{node.emoji}</span>}
        </button>
      </div>
      <p className="mt-2 max-w-[13rem] text-center text-xs font-medium text-zinc-200 leading-snug">{node.title}</p>
      {isBoss && unlocked && <p className="mt-0.5 max-w-[13rem] text-center text-[11px] text-zinc-400 leading-snug">{node.description}</p>}
      {isNext && <p className="mt-1 text-[11px] font-semibold text-cyan-300">▶ 次はここ（約 3 分）</p>}
    </div>
  );
}

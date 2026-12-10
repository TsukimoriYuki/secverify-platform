"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ProgressSnapshot,
  SKILL_CATEGORIES,
  buildSkills,
  buildStreak,
  collectEvents,
  type SkillRow,
} from "@/lib/activity";
import type { ActivityEvent, FoundationId, PlayableStageId } from "@/types/platform";
import { ALL_MODULES, type ModuleTarget, moduleLabel } from "@/data/roadmapData";
import dynamic from "next/dynamic";
import { SkillSheetSection } from "@/components/mypage/SkillSheetSection";

/** バックアップ UI と検証ロジックは、マイページを開いたあとに別チャンクで読み込む（LP の初期ロードに含めない） */
const ProgressBackupInner = dynamic(() => import("@/components/mypage/ProgressBackupSection").then((m) => m.ProgressBackupSection), { ssr: false });

/** マイページが実際に表示されるまで（非表示パネルの間は）読み込まない */
function ProgressBackupSection() {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || shown) return;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) setShown(true);
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);
  return <div ref={ref}>{shown ? <ProgressBackupInner /> : <div className="h-24" aria-hidden />}</div>;
}
import { WeakGuardrails } from "@/components/mypage/WeakGuardrails";
import { useEventBadges } from "@/lib/eventProgress";
import { secretBadges, useRecon } from "@/lib/reconProgress";
import { realLabLines, useRealLab } from "@/lib/realLabProgress";
import { sqlLabLines, useSqlLab } from "@/lib/sqlLabProgress";
import { cliLabLines, useCliLab } from "@/lib/cliLabProgress";
import { pcapLabLines, usePcapLab } from "@/lib/pcapLabProgress";
import { LEVELS, LEVEL_QUESTIONS, type LevelResult, useLevelResult } from "@/lib/levelCheck";

interface MyPageViewProps {
  snapshot: ProgressSnapshot;
  totalScore: number;
  maxScore: number;
  active: boolean;
  onOpenAudit: (auditId: string) => void;
  onOpenModule: (target: ModuleTarget) => void;
  /** 教育モジュールの完了数 / 全数 */
  studyDone: number;
  studyTotal: number;
  /** レベル診断（学習マップ上のモーダル）を開く */
  onStartLevelCheck: () => void;
  /** 実戦ラボ（Patch Sandbox / Mini Burp）を開く */
  onOpenLab: () => void;
  /** 理解度チェックに合格した講座 id（スキルシートの算出に使う） */
  studyPassed: string[];
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

function fmt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const KIND_LABEL: Record<ActivityEvent["kind"], string> = {
  "pr-audit": "PR-",
  stage: "LAB-",
  foundation: "P0-",
  incident: "INC-",
  study: "ST-",
  lab: "LAB2-",
};

function problemId(e: ActivityEvent): string {
  return `${KIND_LABEL[e.kind]}${e.refId.toUpperCase()}`;
}

export function MyPageView({ snapshot, totalScore, maxScore, active, onOpenAudit, onOpenModule, studyDone, studyTotal, onStartLevelCheck, onOpenLab, studyPassed }: MyPageViewProps) {
  if (!active) return null;
  return (
    <Inner
      snapshot={snapshot}
      totalScore={totalScore}
      maxScore={maxScore}
      onOpenAudit={onOpenAudit}
      onOpenModule={onOpenModule}
      studyDone={studyDone}
      studyTotal={studyTotal}
      onStartLevelCheck={onStartLevelCheck}
      onOpenLab={onOpenLab}
      studyPassed={studyPassed}
    />
  );
}

function Inner({
  snapshot,
  totalScore,
  maxScore,
  onOpenAudit,
  onOpenModule,
  studyDone,
  studyTotal,
  onStartLevelCheck,
  onOpenLab,
  studyPassed,
}: Omit<MyPageViewProps, "active">) {
  const [limit, setLimit] = useState(20);
  const level = useLevelResult();
  const eventBadges = useEventBadges();
  const secret = [...secretBadges(useRecon()), ...realLabLines(useRealLab()), ...sqlLabLines(useSqlLab()), ...cliLabLines(useCliLab()), ...pcapLabLines(usePcapLab())];
  const badgeList = Object.entries(eventBadges).sort((a, b) => b[1].at.localeCompare(a[1].at));
  const events = useMemo(() => collectEvents(snapshot), [snapshot]);
  const streak = useMemo(() => buildStreak(events, new Date()), [events]);
  const skills = useMemo(() => buildSkills(snapshot, events), [snapshot, events]);

  const graded = events.filter((e) => !e.review);
  const passes = graded.filter((e) => e.result === "PASS").length;
  const accuracy = graded.length ? passes / graded.length : null;
  const empty = events.length === 0;

  const open = (e: ActivityEvent) => {
    if (e.kind === "pr-audit") onOpenAudit(e.refId);
    else if (e.kind === "stage") onOpenModule({ kind: "stage", id: e.refId as PlayableStageId });
    else if (e.kind === "foundation") onOpenModule({ kind: "foundation", id: e.refId as FoundationId });
    else if (e.kind === "study") onOpenModule({ kind: "study", id: e.refId });
    else if (e.kind === "lab") onOpenLab();
    else onOpenModule({ kind: "incident" });
  };

  return (
    <div className="bg-sv-0 text-zinc-200 min-h-[calc(100vh-48px)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">SOC マイページ</h1>
            <p className="text-xs text-zinc-500 mt-1">このブラウザに保存された実際の記録から集計しています。</p>
          </div>
          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-x-8 gap-y-3 font-mono tabular-nums">
            <Stat label="スコア" value={totalScore.toLocaleString()} unit={`/ ${maxScore.toLocaleString()}`} />
            <Stat label="学習完了" value={String(studyDone)} unit={`/ ${studyTotal} 章`} />
            <Stat label="現在の連続日数" value={String(streak.current)} unit="日" />
            <Stat label="活動日数" value={String(streak.activeDays)} unit="日" />
            <Stat label="初回正答率" value={accuracy === null ? "—" : pct(accuracy)} unit={graded.length ? `${passes}/${graded.length}` : ""} />
          </dl>
        </header>

        <SkillSheetSection snapshot={snapshot} studyPassed={studyPassed} streakDays={streak.current} />

        {/* セキュリティレベル */}
        <section className="space-y-3">
          <SectionHead title="弱点ガードレール" note="間違えた CWE から、CLAUDE.md / .cursor/rules を自動生成" />
          <WeakGuardrails events={events} />
        </section>

        <section className="space-y-3">
          <SectionHead title="Security Level" note="学習マップの診断（6 問）から判定" />
          <LevelPanel level={level} onStart={onStartLevelCheck} onOpenModule={onOpenModule} />
        </section>

        <section className="space-y-3" aria-label="獲得バッジ">
          <SectionHead title="獲得バッジ" note="イベントを全問正解でクリアすると付与されます" />
          <div className="border border-white/10 rounded-md bg-sv-1 p-4" data-testid="mypage-badges">
            {badgeList.length + secret.length === 0 ? (
              <p className="text-xs text-zinc-500">まだバッジはありません。イベントタブの問題に全問正解すると、ここに並びます。</p>
            ) : (
              <ul className="flex flex-wrap gap-3">
                {badgeList.map(([id, b]) => (
                  <li key={id} className="rounded-md border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs">
                    <span aria-hidden>🏅 </span>
                    <span className="font-semibold text-amber-200">{b.badgeTitle}</span>
                    <span className="ml-2 font-mono text-zinc-400">{b.roundLabel}・{b.at.slice(0, 10)}</span>
                  </li>
                ))}
                {secret.map((t) => (
                  <li key={t} data-secret-badge className="rounded-md border border-fuchsia-400/40 bg-fuchsia-400/10 px-3 py-2 text-xs">
                    <span className="font-semibold text-fuchsia-200">{t}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <ProgressBackupSection />

        {/* Audit Streak */}
        <section className="space-y-3">
          <SectionHead title="Audit Streak" note={`直近 26 週 · 最長 ${streak.longest} 日連続`} />
          <div className="border border-white/10 rounded-md bg-sv-1 p-4 overflow-x-auto dark-scroll">
            <Heatmap streak={streak} />
            {empty && <p className="text-xs text-zinc-500 mt-3">まだ記録がありません。最初の 1 問を解くと、ここに色が付きます。</p>}
          </div>
        </section>

        {/* Skill map */}
        <section className="space-y-3">
          <SectionHead title="防御力スキルマップ" note="習熟度 = 解いた問題 ÷ 公開中の問題 / 正答率 = 初回提出のうち正解の割合" />
          <div className="border border-white/10 rounded-md bg-sv-1 grid md:grid-cols-[280px_1fr]">
            <div className="p-4 flex items-center justify-center border-b md:border-b-0 md:border-r border-white/10">
              <Radar skills={skills} />
            </div>
            <ul className="divide-y divide-white/10">
              {skills.map((s) => (
                <SkillBar key={s.id} s={s} />
              ))}
            </ul>
          </div>
        </section>

        {/* Audit Log */}
        <section className="space-y-3">
          <SectionHead title="Audit Log" note={`${events.length} 件`} />
          <div className="border border-white/10 rounded-md bg-sv-1 overflow-x-auto dark-scroll">
            {empty ? (
              <p className="px-4 py-6 text-xs text-zinc-500 font-mono">$ tail audit.log — (no entries)</p>
            ) : (
              <table className="w-full text-left font-mono text-xs min-w-[620px]">
                <thead>
                  <tr className="border-b border-white/10 text-zinc-500">
                    <th className="px-4 py-2 font-normal">ID</th>
                    <th className="px-2 py-2 font-normal">CWE</th>
                    <th className="px-2 py-2 font-normal">結果</th>
                    <th className="px-2 py-2 font-normal">日時</th>
                    <th className="px-4 py-2 font-normal">タイトル</th>
                  </tr>
                </thead>
                <tbody>
                  {events.slice(0, limit).map((e) => (
                    <tr
                      key={e.id}
                      onClick={() => open(e)}
                      onKeyDown={(ev) => ev.key === "Enter" && open(e)}
                      tabIndex={0}
                      role="link"
                      className="border-b border-white/5 last:border-0 hover:bg-white/[0.04] focus:bg-white/[0.04] focus:outline-none cursor-pointer transition-colors duration-100"
                    >
                      <td className="px-4 py-2 text-zinc-200 whitespace-nowrap">{problemId(e)}</td>
                      <td className="px-2 py-2 text-zinc-400 whitespace-nowrap">{e.cweCode}</td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        <span className={e.result === "PASS" ? "text-emerald-400" : "text-red-400"}>{e.result}</span>
                        {e.review && <span className="text-zinc-500"> (review)</span>}
                      </td>
                      <td className="px-2 py-2 text-zinc-500 whitespace-nowrap tabular-nums">{fmt(e.at)}</td>
                      <td className="px-4 py-2 text-zinc-400 font-sans truncate max-w-[22rem]">{e.title}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {events.length > limit && (
              <button
                type="button"
                onClick={() => setLimit((n) => n + 30)}
                className="w-full px-4 py-2 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border-t border-white/10 cursor-pointer transition-colors duration-100"
              >
                さらに表示（残り {events.length - limit} 件）
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function LevelPanel({
  level,
  onStart,
  onOpenModule,
}: {
  level: LevelResult | null;
  onStart: () => void;
  onOpenModule: (t: ModuleTarget) => void;
}) {
  if (!level) {
    return (
      <div className="border border-white/10 rounded-md bg-sv-1 p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-zinc-400">
          <span className="font-mono text-zinc-500">$ level --status</span>　未診断です。6 問・約 3 分で、現在地とおすすめの開始位置が分かります。
        </p>
        <button
          type="button"
          onClick={onStart}
          className="h-8 px-3 rounded-md border border-emerald-400/40 text-xs text-emerald-300 hover:bg-emerald-400/10 cursor-pointer"
        >
          診断を始める
        </button>
      </div>
    );
  }
  const rec = ALL_MODULES.find((m) => m.no === level.recommendedNo);
  const weak = LEVEL_QUESTIONS.filter((q) => level.weak.includes(q.id));
  return (
    <div className="border border-white/10 rounded-md bg-sv-1 p-4 flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2 min-w-0">
        <p className="font-mono tabular-nums text-sm text-zinc-50">
          {LEVELS[level.level].label}
          <span className="ml-3 text-xs text-zinc-500">
            {level.score}/{level.total}
          </span>
        </p>
        <p className="text-xs text-zinc-400">
          弱点:{" "}
          {weak.length === 0 ? (
            <span className="text-emerald-400">なし</span>
          ) : (
            weak.map((q) => (
              <span key={q.id} className="inline-block mr-1.5 px-1.5 py-0.5 rounded-sm bg-amber-400/10 text-amber-300">
                {q.domain}
              </span>
            ))
          )}
        </p>
        {rec?.target && (
          <p className="text-xs text-zinc-400">
            次の一手:{" "}
            <button
              type="button"
              onClick={() => onOpenModule(rec.target as ModuleTarget)}
              className="text-emerald-300 hover:underline cursor-pointer"
            >
              {moduleLabel(rec)}
            </button>
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onStart}
        className="h-8 px-3 rounded-md border border-white/15 text-xs text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
      >
        再診断する
      </button>
    </div>
  );
}

function SectionHead({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
      <span className="text-xs text-zinc-500">{note}</span>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <dt className="text-[11px] text-zinc-500 font-sans">{label}</dt>
      <dd className="text-xl text-zinc-50 font-semibold leading-tight">
        {value} <span className="text-[11px] text-zinc-500 font-normal">{unit}</span>
      </dd>
    </div>
  );
}

const HEAT = ["bg-white/[0.06]", "bg-emerald-400/30", "bg-emerald-400/55", "bg-emerald-400/85"];

function Heatmap({ streak }: { streak: ReturnType<typeof buildStreak> }) {
  const cell = 12;
  const gap = 3;
  return (
    <div className="inline-block">
      <div className="relative h-4 text-[10px] text-zinc-500 mb-1" style={{ width: streak.weeks.length * (cell + gap) }}>
        {streak.monthLabels.map((m) => (
          <span key={m.col} className="absolute" style={{ left: m.col * (cell + gap) }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="flex" style={{ gap }} role="img" aria-label="日別の活動回数">
        {streak.weeks.map((col, i) => (
          <div key={i} className="flex flex-col" style={{ gap }}>
            {col.map((c) => (
              <div
                key={c.key}
                title={c.future ? undefined : `${c.key}: ${c.count} 回`}
                className={`rounded-[2px] ${c.future ? "opacity-0" : HEAT[Math.min(c.count, 3)]}`}
                style={{ width: cell, height: cell }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function SkillBar({ s }: { s: SkillRow }) {
  return (
    <li className="px-4 py-3 space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-zinc-200">{s.label}</span>
        <span className="font-mono tabular-nums text-zinc-500">
          {s.done}/{s.total} · 正答率 {s.accuracy === null ? "—" : pct(s.accuracy)}
        </span>
      </div>
      <div className="h-1.5 rounded-sm bg-white/[0.06] overflow-hidden" role="meter" aria-valuenow={Math.round(s.mastery * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`${s.label} の習熟度`}>
        <div className="h-full bg-emerald-400 transition-[width] duration-150" style={{ width: pct(s.mastery) }} />
      </div>
    </li>
  );
}

function Radar({ skills }: { skills: SkillRow[] }) {
  const size = 240;
  const c = size / 2;
  const r = 82;
  const n = SKILL_CATEGORIES.length;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return `${(c + Math.cos(a) * r * v).toFixed(1)},${(c + Math.sin(a) * r * v).toFixed(1)}`;
  };
  const ring = (v: number) => skills.map((_, i) => pt(i, v)).join(" ");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px]" role="img" aria-label="カテゴリ別の習熟度レーダーチャート">
      {[0.25, 0.5, 0.75, 1].map((v) => (
        <polygon key={v} points={ring(v)} fill="none" stroke="rgb(255 255 255 / 0.1)" />
      ))}
      {skills.map((_, i) => (
        <line key={i} x1={c} y1={c} x2={pt(i, 1).split(",")[0]} y2={pt(i, 1).split(",")[1]} stroke="rgb(255 255 255 / 0.1)" />
      ))}
      <polygon points={skills.map((s, i) => pt(i, s.mastery)).join(" ")} fill="rgb(52 211 153 / 0.18)" stroke="#34D399" strokeWidth="1.5" />
      {skills.map((s, i) => {
        const [x, y] = pt(i, 1.2).split(",").map(Number);
        return (
          <text key={s.id} x={x} y={y} fontSize="10" fill="#A1A1AA" textAnchor="middle" dominantBaseline="middle">
            {s.short}
          </text>
        );
      })}
    </svg>
  );
}

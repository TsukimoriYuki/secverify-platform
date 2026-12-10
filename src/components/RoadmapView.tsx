"use client";

import React, { useEffect, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { LevelCheckModal } from "@/components/study/LevelCheckModal";
import { LEVELS, LEVEL_QUESTIONS, clearLevelResult, isSkippable, loadLevelResult, saveLevelResult, useLevelResult } from "@/lib/levelCheck";
import {
  AVAILABLE_MODULES,
  ModuleTarget,
  RoadmapModule,
  ROADMAP_PHASES,
  TOTAL_MODULES,
  moduleLabel,
} from "@/data/roadmapData";

interface RoadmapViewProps {
  /** モジュール番号 → 完了しているか（公開中のみ） */
  doneByNo: Record<number, boolean>;
  onOpenModule: (target: ModuleTarget) => void;
  /** 値が増えるたびにレベル診断モーダルを開く（マイページ等から呼ぶ） */
  levelCheckSignal?: number;
}

type Filter = "all" | "available" | "incomplete";

export function RoadmapView({ doneByNo, onOpenModule, levelCheckSignal = 0 }: RoadmapViewProps) {
  const isDone = (m: RoadmapModule) => Boolean(m.target && doneByNo[m.no]);

  const doneCount = AVAILABLE_MODULES.filter(isDone).length;
  const nextModule = AVAILABLE_MODULES.find((m) => !isDone(m)) ?? null;
  const currentPhaseId = nextModule
    ? (ROADMAP_PHASES.find((p) => p.modules.some((m) => m.no === nextModule.no))?.id ?? 0)
    : 5;

  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set([currentPhaseId]));
  const [drawer, setDrawer] = useState<RoadmapModule | null>(null);
  const levelResult = useLevelResult();
  const [levelOpen, setLevelOpen] = useState(false);

  // 外部（マイページ等）からの合図で診断モーダルを開く（描画中の state 調整）
  const [seenSignal, setSeenSignal] = useState(levelCheckSignal);
  if (levelCheckSignal !== seenSignal) {
    setSeenSignal(levelCheckSignal);
    if (levelCheckSignal > 0) setLevelOpen(true);
  }

  /** 推奨モジュールの Phase を開き、該当行までスクロールして目に入れる */
  const reveal = (no: number) => {
    const phase = ROADMAP_PHASES.find((p) => p.modules.some((m) => m.no === no));
    if (!phase) return;
    setFilter("all");
    setExpanded((prev) => new Set(prev).add(phase.id));
    window.setTimeout(() => {
      document.getElementById(`module-${no}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  };

  const recommendedModule = levelResult ? AVAILABLE_MODULES.find((m) => m.no === levelResult.recommendedNo) : undefined;

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const matches = (m: RoadmapModule): boolean => {
    if (filter === "available") return Boolean(m.target);
    if (filter === "incomplete") return Boolean(m.target) && !isDone(m);
    return true;
  };

  const allOpen = ROADMAP_PHASES.every((p) => expanded.has(p.id));
  const toggleAll = () => setExpanded(allOpen ? new Set() : new Set(ROADMAP_PHASES.map((p) => p.id)));
  const togglePhase = (id: number) =>
    setExpanded((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const hasStarted = doneCount > 0;

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: `すべて (${TOTAL_MODULES})` },
    { id: "available", label: `今すぐ受講可能 (${AVAILABLE_MODULES.length})` },
    { id: "incomplete", label: `未完了 (${AVAILABLE_MODULES.length - doneCount})` },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <header className="space-y-2">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#0F172A]">
          セキュリティエンジニア育成ロードマップ
        </h1>
        <p className="text-sm text-[#475569]">
          完全未経験から、設計防御（AppSec）・調査復旧（SOC/CSIRT）の実務水準まで。
        </p>
      </header>

      {/* セキュリティレベル診断 */}
      <div className="mt-6 rounded-lg border border-slate-200 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          {levelResult ? (
            <>
              <p className="text-xs text-[#64748B]">セキュリティレベル診断の結果</p>
              <p className="text-sm font-semibold text-[#0F172A]">
                {LEVELS[levelResult.level].label}
                <span className="ml-2 text-xs font-normal text-[#475569] tabular-nums">
                  {levelResult.score} / {levelResult.total} 問正解
                </span>
              </p>
              {levelResult.weak.length > 0 && (
                <p className="text-xs text-[#475569] flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span>弱点:</span>
                  {LEVEL_QUESTIONS.filter((q) => levelResult.weak.includes(q.id)).map((q) => (
                    <span key={q.id} className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                      {q.domain}
                    </span>
                  ))}
                </p>
              )}
              {recommendedModule && (
                <p className="text-xs text-[#475569] truncate">おすすめの開始位置：{moduleLabel(recommendedModule)}</p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-[#0F172A]">セキュリティレベル診断（約 3 分・6 問）</p>
              <p className="text-xs text-[#475569]">いまの理解度から、おすすめの開始位置を案内します。受講はいつでも自由です。</p>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {levelResult && recommendedModule && (
            <button
              type="button"
              onClick={() => reveal(recommendedModule.no)}
              className="h-9 px-3 whitespace-nowrap rounded-md border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
            >
              マップで位置を見る
            </button>
          )}
          {levelResult && recommendedModule?.target && (
            <button
              type="button"
              onClick={() => onOpenModule(recommendedModule.target as ModuleTarget)}
              className="h-9 px-3 whitespace-nowrap rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              おすすめから始める
            </button>
          )}
          <button
            type="button"
            onClick={() => setLevelOpen(true)}
            className="h-9 px-3 whitespace-nowrap rounded-md border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
          >
            {levelResult ? "診断をやり直す" : "診断を始める"}
          </button>
          {levelResult && (
            <button
              type="button"
              onClick={() => {
                clearLevelResult();
              }}
              className="h-9 px-2 whitespace-nowrap text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              結果を消す
            </button>
          )}
        </div>
      </div>

      {/* 次のステップ */}
      <div className="mt-6 rounded-lg border border-slate-200 bg-[#F8FAFC] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          {nextModule ? (
            <>
              <p className="text-xs text-[#64748B]">次のステップ</p>
              <p className="text-sm font-semibold text-[#0F172A] truncate">
                {moduleLabel(nextModule)}
                {nextModule.minutes ? `（約${nextModule.minutes}分）` : ""}
              </p>
            </>
          ) : (
            <p className="text-sm font-semibold text-[#0F172A]">公開中のモジュールをすべて完了しました</p>
          )}
          <p className="text-xs text-[#64748B] tabular-nums">
            {doneCount} / {AVAILABLE_MODULES.length} 公開モジュール完了（全{TOTAL_MODULES}モジュール構成）
          </p>
        </div>
        {nextModule?.target && (
          <button
            type="button"
            onClick={() => onOpenModule(nextModule.target as ModuleTarget)}
            className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            {hasStarted ? "続きから始める" : "ここから始める"}
          </button>
        )}
      </div>

      {/* フィルタ */}
      <div className="mt-6 flex flex-wrap items-center gap-x-1 gap-y-2 border-b border-slate-200 pb-3">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`h-8 px-3 rounded-md text-xs cursor-pointer ${
              filter === f.id ? "bg-[#0F172A] text-white font-medium" : "text-[#475569] hover:bg-[#F1F5F9]"
            }`}
          >
            {f.label}
          </button>
        ))}
        <button
          type="button"
          onClick={toggleAll}
          className="ml-auto h-8 px-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
        >
          {allOpen ? "すべて折りたたむ" : "すべて展開"}
        </button>
      </div>

      {/* タイムライン */}
      <ol className="relative mt-2">
        <span className="absolute left-[11px] top-6 bottom-6 w-px bg-slate-200" aria-hidden />
        {ROADMAP_PHASES.map((phase) => {
          const visible = phase.modules.filter(matches);
          if (filter !== "all" && visible.length === 0) return null;
          const available = phase.modules.filter((m) => m.target);
          const done = available.filter(isDone).length;
          const phaseComplete = available.length === phase.modules.length && done === available.length;
          const isCurrent = phase.id === currentPhaseId && !phaseComplete;
          const open = filter !== "all" ? true : expanded.has(phase.id);
          const [phaseTitle, phaseName] = phase.name.split("　");

          return (
            <li key={phase.id} className="relative pl-9 border-b border-slate-200 last:border-b-0">
              <span className="absolute left-0 top-[22px]">
                <PhaseNode complete={phaseComplete} current={isCurrent} final={phase.id === 5} />
              </span>
              <button
                type="button"
                onClick={() => togglePhase(phase.id)}
                aria-expanded={open}
                disabled={filter !== "all"}
                className="w-full text-left py-4 flex items-start gap-3 cursor-pointer disabled:cursor-default"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#0F172A]">
                    {phaseTitle}　{phaseName}
                  </span>
                  <span className="block mt-0.5 text-xs text-[#475569] leading-relaxed">{phase.goal}</span>
                </span>
                <span className="shrink-0 flex items-center gap-3 pt-0.5">
                  <span className="hidden sm:inline text-xs text-[#64748B]">{phase.standards}</span>
                  <span className="font-mono text-xs tabular-nums text-[#0F172A]" title="完了 / 公開中のモジュール数">
                    {done} / {available.length}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#64748B] transition-transform ${open ? "rotate-180" : ""}`}
                  />
                </span>
              </button>

              {open && (
                <ul className="pb-3">
                  {visible.map((m) => {
                    const completed = isDone(m);
                    const clickable = Boolean(m.target);
                    return (
                      <li key={m.no} id={`module-${m.no}`} className="scroll-mt-24">
                        <button
                          type="button"
                          onClick={() => (m.target ? onOpenModule(m.target) : setDrawer(m))}
                          className="w-full text-left py-2.5 flex items-center gap-3 rounded-md hover:bg-[#F8FAFC] px-2 -mx-2 cursor-pointer"
                        >
                          <span
                            className={`font-mono text-xs tabular-nums w-6 shrink-0 ${
                              clickable ? "text-[#64748B]" : "text-[#94A3B8]"
                            }`}
                          >
                            {String(m.no).padStart(2, "0")}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block text-sm ${
                                clickable ? "text-[#0F172A] font-medium" : "text-[#94A3B8]"
                              }`}
                            >
                              {m.title}
                            </span>
                            <span className={`block text-xs ${clickable ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                              {m.standard}
                            </span>
                          </span>
                          {levelResult && levelResult.recommendedNo === m.no && (
                            <span className="shrink-0 rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                              おすすめ開始
                            </span>
                          )}
                          {levelResult && levelResult.recommendedNo !== m.no && clickable && !completed && isSkippable(levelResult, m.no) && (
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                              スキップ可
                            </span>
                          )}
                          <span className="shrink-0 text-xs">
                            {completed ? (
                              <span className="inline-flex items-center gap-1 text-[#059669] font-medium">
                                <Check className="w-3.5 h-3.5" />
                                完了
                              </span>
                            ) : clickable ? (
                              <span className="text-[#2563EB] font-medium">
                                {m.minutes ? `約${m.minutes}分` : "開く"}
                              </span>
                            ) : (
                              <span className="text-[#94A3B8]">公開予定</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      <GraduationSection />

      {levelOpen && (
        <LevelCheckModal
          onClose={() => {
            setLevelOpen(false);
            const saved = loadLevelResult();
            if (saved) reveal(saved.recommendedNo);
          }}
          onComplete={(r) => {
            saveLevelResult(r);
          }}
          onStart={(no) => {
            const target = AVAILABLE_MODULES.find((m) => m.no === no)?.target;
            setLevelOpen(false);
            reveal(no);
            if (target) onOpenModule(target);
          }}
        />
      )}

      {drawer && <SyllabusDrawer module={drawer} onClose={() => setDrawer(null)} />}
    </div>
  );
}

function PhaseNode({ complete, current, final }: { complete: boolean; current: boolean; final: boolean }) {
  if (complete) {
    return (
      <span className="w-6 h-6 rounded-full bg-[#059669] flex items-center justify-center" aria-label="完了">
        <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
      </span>
    );
  }
  if (final) {
    return (
      <span
        className={`w-6 h-6 rounded-full border-2 bg-[#FFFFFF] flex items-center justify-center ${
          current ? "border-[#2563EB]" : "border-slate-300"
        }`}
        aria-label="最終ゴール"
      >
        <span className={`w-2.5 h-2.5 rounded-full ${current ? "bg-[#2563EB]" : "bg-slate-300"}`} />
      </span>
    );
  }
  if (current) {
    return <span className="block w-6 h-6 rounded-full bg-[#2563EB] ring-4 ring-[#DBEAFE]" aria-label="進行中" />;
  }
  return <span className="block w-6 h-6 rounded-full border-2 border-slate-300 bg-[#FFFFFF]" aria-label="未着手" />;
}

function SyllabusDrawer({ module: m, onClose }: { module: RoadmapModule; onClose: () => void }) {
  const s = m.syllabus;
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={`${moduleLabel(m)} のシラバス`}>
      <button type="button" aria-label="閉じる" onClick={onClose} className="absolute inset-0 bg-[#0F172A]/30 cursor-default" />
      <aside className="absolute right-0 top-0 bottom-0 w-[min(420px,100vw)] bg-[#FFFFFF] shadow-xl flex flex-col">
        <div className="px-5 h-12 border-b border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-sm font-semibold text-[#0F172A]">シラバス</span>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            aria-label="閉じる"
            className="p-1 rounded hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 text-sm">
          <div className="space-y-1">
            <p className="font-mono text-xs text-[#64748B]">モジュール {String(m.no).padStart(2, "0")} · 公開予定</p>
            <h2 className="text-base font-semibold text-[#0F172A] leading-snug">{m.title}</h2>
            <p className="text-xs text-[#475569]">対象規格: {m.standard}</p>
          </div>
          {s && (
            <>
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[#0F172A]">身につく実務スキル</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-[#475569] leading-relaxed">
                  {s.skills.map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
              </section>
              <section className="space-y-2 border-t border-slate-200 pt-5">
                <h3 className="text-xs font-semibold text-[#0F172A]">演習形式・使用ツール</h3>
                <p className="text-[#475569] leading-relaxed">{s.format}</p>
              </section>
              <section className="space-y-2 border-t border-slate-200 pt-5">
                <h3 className="text-xs font-semibold text-[#0F172A]">答え合わせ後に習得する、2026年標準の対策</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-[#475569] leading-relaxed">
                  {s.modernPractices.map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
              </section>
            </>
          )}
          <p className="text-xs text-[#94A3B8] border-t border-slate-200 pt-4">
            このモジュールはまだ公開されていません。公開までは、公開中のモジュールで先に進められます。
          </p>
        </div>
      </aside>
    </div>
  );
}

export function GraduationSection() {
  const canDo = [
    "脆弱性の再現と影響評価",
    "本番品質の防御実装と PR レビュー",
    "AI 開発環境の規約統制（.cursor/rules / CLAUDE.md）",
    "ログ・PCAP による侵入経路の特定",
    "初動の封じ込め判断と CSIRT 報告書の作成",
  ];
  return (
    <section className="mt-12 space-y-8 text-sm leading-relaxed text-[#475569]">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-[#0F172A]">全30モジュールを終えたときの到達レベル</h2>
        <p className="text-xs text-[#64748B]">
          現在公開中は {AVAILABLE_MODULES.length} モジュールです。ここに書くのは、全モジュール公開後の設計上の到達目標です。
        </p>
      </div>

      <div className="space-y-6 divide-y divide-slate-200 [&>div]:pt-6 [&>div:first-child]:pt-0">
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-[#0F172A]">到達するエンジニア像</h3>
          <p>ジュニアからミドル初期の、AppSec（プロダクトセキュリティ）、SOC・CSIRT の初動対応、SecDevOps の水準です。</p>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-[#0F172A]">業界標準との対応</h3>
          <p>
            OWASP ASVS のレベル1〜2 に沿った実装・確認と、情報処理安全確保支援士（登録セキスペ）レベルの知識を、コードの修正とログ調査として手を動かして実行できる実践力を目指します。資格そのものの取得を保証するものではありません。
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[#0F172A]">卒業時に自力でできる5つの実務スキル</h3>
          <ol className="space-y-1">
            {canDo.map((c, i) => (
              <li key={c} className="flex gap-3">
                <span className="font-mono text-xs text-[#94A3B8] pt-0.5">{i + 1}</span>
                <span>{c}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-[#0F172A]">対象外の領域</h3>
          <p>
            次の領域は扱いません。OS カーネルやバイナリのゼロデイ解析、大規模な Active Directory 環境に対する高度なレッドチーム侵入テスト、マルウェアの逆アセンブル解析です。
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[#0F172A]">キャリアの目安（2026年・国内市場）</h3>
          <dl className="space-y-3">
            <div>
              <dt className="font-medium text-[#0F172A]">IT 未経験・学生</dt>
              <dd>
                脆弱性診断や SOC / CSIRT 運用のジュニア枠（年収 400万〜500万円帯）の選考に、実技ポートフォリオ付きで挑める水準です。
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#0F172A]">Web 開発・インフラの経験者</dt>
              <dd>
                事業会社の AppSec や社内セキュリティ推進担当（年収 550万〜800万円帯）へのキャリアチェンジや、年収アップが狙える実践水準です。
              </dd>
            </div>
          </dl>
          <p className="text-xs text-[#94A3B8]">年収帯は一般的な市場の目安で、個人の結果を保証するものではありません。</p>
        </div>
      </div>
    </section>
  );
}

"use client";

import React, { useState } from "react";
import {
  PanelLeftClose,
  PanelLeftOpen,
  CheckCircle2,
  Circle,
  Lock,
} from "lucide-react";
import { CURRICULUM_STAGES } from "@/data/curriculumData";
import { PlayableStageId, StageProgress } from "@/types/platform";
import { Stage01Lab } from "@/components/learn/Stage01Lab";
import { Stage12Lab } from "@/components/learn/Stage12Lab";
import { Stage21IdorLab } from "@/components/learn/Stage21IdorLab";
import { Stage31SqliLab } from "@/components/learn/Stage31SqliLab";
import { ComingSoonStageView } from "@/components/learn/StageSharedPanels";

interface LearnViewProps {
  selectedStageId: string;
  onSelectStage: (stageId: string) => void;
  stageProgress: Record<PlayableStageId, StageProgress>;
  onMarkStageExploited: (stageId: PlayableStageId) => void;
  onCompleteStageRemediation: (stageId: PlayableStageId) => void;
  onOpenChallenge: () => void;
}

export function LearnView({
  selectedStageId,
  onSelectStage,
  stageProgress,
  onMarkStageExploited,
  onCompleteStageRemediation,
  onOpenChallenge,
}: LearnViewProps) {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  const activeStage =
    CURRICULUM_STAGES.find((s) => s.id === selectedStageId) ?? CURRICULUM_STAGES[0];

  const groupedStages = [0, 1, 2, 3, 4].map((group) => {
    const items = CURRICULUM_STAGES.filter((s) => s.stageGroup === group);
    return {
      group,
      label: items[0]?.stageGroupLabel ?? `Stage ${group}`,
      items,
    };
  });

  const playableIds: PlayableStageId[] = ["0-1", "1-2", "2-1", "3-1"];
  const completedCount = playableIds.filter((id) => stageProgress[id]?.patched).length;

  return (
    <div className="flex h-[calc(100vh-48px)] overflow-hidden bg-[#FFFFFF]">
      {/* COLLAPSIBLE LEFT CURRICULUM SIDEBAR (All 5 Stages / 15 Curriculums) */}
      {sidebarOpen && (
        <aside className="w-64 xl:w-72 shrink-0 bg-[#F8FAFC] border-r border-slate-200 flex flex-col min-h-0">
          <div className="shrink-0 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-[#0F172A]">
                実務カリキュラム（全15講座）
              </div>
              <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                公開中4ステージ · {completedCount}/4 完了
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="p-1 rounded hover:bg-[#E2E8F0]/60 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              title="サイドバーを折りたたむ"
              aria-label="サイドバーを折りたたむ"
            >
              <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <nav
            className="flex-1 overflow-y-auto px-3 py-3 space-y-5"
            aria-label="全5段階セキュリティカリキュラム"
          >
            {groupedStages.map((grp) => (
              <div key={grp.group} className="space-y-1">
                <div className="px-2 pb-1 text-[11px] font-semibold text-[#475569]">
                  {grp.label}
                </div>
                <ul className="space-y-0.5">
                  {grp.items.map((item) => {
                    const isSelected = item.id === activeStage.id;
                    const isDone =
                      item.playable &&
                      stageProgress[item.id as PlayableStageId]?.patched;

                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelectStage(item.id)}
                          className={`w-full text-left px-2 py-2 rounded-md flex items-start gap-2 text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-[#EFF6FF] text-[#0F172A] font-medium"
                              : item.playable
                              ? "text-[#0F172A] hover:bg-[#F1F5F9]"
                              : "text-[#64748B] hover:bg-[#F1F5F9]/70"
                          }`}
                        >
                          <span className="mt-0.5 shrink-0">
                            {isDone ? (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-[#059669]"
                                strokeWidth={2}
                              />
                            ) : item.playable ? (
                              <Circle
                                className={`w-3.5 h-3.5 ${
                                  isSelected ? "text-[#2563EB]" : "text-[#94A3B8]"
                                }`}
                                strokeWidth={2}
                              />
                            ) : (
                              <Lock className="w-3 h-3 text-[#CBD5E1]" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[10px] text-[#64748B]">
                                {item.id} · {item.cweCode}
                              </span>
                              {!item.playable && (
                                <span className="font-mono text-[9px] text-[#94A3B8]">
                                  Soon
                                </span>
                              )}
                            </div>
                            <div className="leading-snug mt-0.5 line-clamp-2">
                              {item.title}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>
      )}

      {/* MAIN LAB CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* Stage Context Header */}
        <div className="shrink-0 bg-[#FFFFFF] border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="p-1 rounded hover:bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] cursor-pointer shrink-0"
                title="カリキュラム一覧を開く"
                aria-label="カリキュラム一覧を開く"
              >
                <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} />
              </button>
            )}
            <span className="font-mono text-xs text-[#64748B] shrink-0">
              Stage {activeStage.id}
            </span>
            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569] shrink-0">
              {activeStage.levelBadge}
            </span>
            <span className="font-mono text-xs font-semibold text-[#DC2626] shrink-0">
              {activeStage.cweCode}
            </span>
            <h1 className="text-sm font-semibold text-[#0F172A] truncate">
              {activeStage.title}
            </h1>
          </div>

          {activeStage.playable && (
            <div className="flex items-center gap-3 text-xs font-mono shrink-0">
              <span
                className={
                  stageProgress[activeStage.id as PlayableStageId]?.exploited
                    ? "text-[#059669]"
                    : "text-[#64748B]"
                }
              >
                {stageProgress[activeStage.id as PlayableStageId]?.exploited
                  ? "✓ 攻撃検証済"
                  : "○ 攻撃を再現"}
              </span>
              <span className="text-slate-300">→</span>
              <span
                className={
                  stageProgress[activeStage.id as PlayableStageId]?.patched
                    ? "text-[#059669] font-medium"
                    : "text-[#64748B]"
                }
              >
                {stageProgress[activeStage.id as PlayableStageId]?.patched
                  ? "✓ 修正・AI規約発行済"
                  : "○ パッチ適用"}
              </span>
            </div>
          )}
        </div>

        {/* Active Stage Interactive Lab OR Coming Soon Syllabus */}
        {activeStage.id === "0-1" && (
          <Stage01Lab
            exploited={stageProgress["0-1"].exploited}
            patched={stageProgress["0-1"].patched}
            onMarkExploited={() => onMarkStageExploited("0-1")}
            onCompleteRemediation={() => onCompleteStageRemediation("0-1")}
            onSelectNextStage={(id) => onSelectStage(id)}
          />
        )}

        {activeStage.id === "1-2" && (
          <Stage12Lab
            exploited={stageProgress["1-2"].exploited}
            patched={stageProgress["1-2"].patched}
            onMarkExploited={() => onMarkStageExploited("1-2")}
            onCompleteRemediation={() => onCompleteStageRemediation("1-2")}
            onSelectNextStage={(id) => onSelectStage(id)}
          />
        )}

        {activeStage.id === "2-1" && (
          <Stage21IdorLab
            exploited={stageProgress["2-1"].exploited}
            patched={stageProgress["2-1"].patched}
            onMarkExploited={() => onMarkStageExploited("2-1")}
            onCompleteRemediation={() => onCompleteStageRemediation("2-1")}
            onSelectNextStage={(id) => onSelectStage(id)}
          />
        )}

        {activeStage.id === "3-1" && (
          <Stage31SqliLab
            exploited={stageProgress["3-1"].exploited}
            patched={stageProgress["3-1"].patched}
            onMarkExploited={() => onMarkStageExploited("3-1")}
            onCompleteRemediation={() => onCompleteStageRemediation("3-1")}
          />
        )}

        {!activeStage.playable && (
          <ComingSoonStageView
            stage={activeStage}
            onSelectPlayable={(id) => onSelectStage(id)}
            onOpenChallenge={onOpenChallenge}
          />
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Circle, Lock, ListTree, X } from "lucide-react";
import { CURRICULUM_STAGES } from "@/data/curriculumData";
import { FoundationId, PlayableStageId, StageProgress } from "@/types/platform";
import { Stage01Lab } from "@/components/learn/Stage01Lab";
import { Stage12Lab } from "@/components/learn/Stage12Lab";
import { Stage21IdorLab } from "@/components/learn/Stage21IdorLab";
import { Stage31SqliLab } from "@/components/learn/Stage31SqliLab";
import { ScaffoldingPilot } from "@/components/scaffolding/ScaffoldingPilot";
import { ComingSoonStageView, StageLabProps } from "@/components/learn/StageSharedPanels";

/** 足場 UI（逆算フック・理解度レンズ・コード付箋）を差し込む演習ステージ */
const PILOT_STAGES: string[] = ["0-1", "1-2", "2-1", "3-1"];

interface LearnViewProps {
  selectedStageId: string;
  onSelectStage: (stageId: string) => void;
  stageProgress: Record<PlayableStageId, StageProgress>;
  onMarkStageExploited: (stageId: PlayableStageId) => void;
  onCompleteStageRemediation: (stageId: PlayableStageId) => void;
  onRecordStageHint: (stageId: PlayableStageId, level: number) => void;
  onRecordStageAttempt: (stageId: PlayableStageId, correct: boolean) => void;
  onOpenPrAudit: () => void;
  onOpenChallenge: () => void;
  onOpenFoundation: (id: FoundationId) => void;
}

const PLAYABLE_IDS: PlayableStageId[] = ["0-1", "1-2", "2-1", "3-1"];

export function LearnView({
  selectedStageId,
  onSelectStage,
  stageProgress,
  onMarkStageExploited,
  onCompleteStageRemediation,
  onRecordStageHint,
  onRecordStageAttempt,
  onOpenPrAudit,
  onOpenChallenge,
  onOpenFoundation,
}: LearnViewProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeStage =
    CURRICULUM_STAGES.find((s) => s.id === selectedStageId) ?? CURRICULUM_STAGES[0];
  const completedCount = PLAYABLE_IDS.filter((id) => stageProgress[id]?.patched).length;

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const selectAndClose = (id: string) => {
    onSelectStage(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0 });
  };

  const labProps = (id: PlayableStageId): StageLabProps => ({
    progress: stageProgress[id],
    onMarkExploited: () => onMarkStageExploited(id),
    onCompleteRemediation: () => onCompleteStageRemediation(id),
    onRecordHint: (level) => onRecordStageHint(id, level),
    onRecordAttempt: (correct) => onRecordStageAttempt(id, correct),
    onSelectStage: (next) => selectAndClose(next),
    onOpenPrAudit,
    onOpenChallenge,
    onOpenFoundation,
  });

  const groupedStages = [0, 1, 2, 3, 4].map((group) => {
    const items = CURRICULUM_STAGES.filter((s) => s.stageGroup === group);
    return { group, label: items[0]?.stageGroupLabel ?? `Stage ${group}`, items };
  });

  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#FFFFFF]">
      {/* Stage bar */}
      <div className="sticky top-12 z-30 bg-[#FFFFFF]/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-12 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="h-8 px-2.5 rounded-md border border-slate-200 hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
          >
            <ListTree className="w-3.5 h-3.5 text-[#2563EB]" />
            ステージ切替
            <span className="text-[#64748B] font-normal tabular-nums">{completedCount}/4</span>
          </button>
          <div className="min-w-0 flex items-baseline gap-2">
            <span className="text-xs text-[#64748B] shrink-0">
              {activeStage.id} · {activeStage.cweCode.split(" ")[0]}
            </span>
            <h1 className="text-sm font-semibold text-[#0F172A] truncate">{activeStage.title}</h1>
          </div>
        </div>
      </div>

      {/* Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="ステージ一覧">
          <button
            type="button"
            aria-label="閉じる"
            className="absolute inset-0 bg-[#0F172A]/30 cursor-default"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute left-0 top-0 bottom-0 w-[min(22rem,90vw)] bg-[#FFFFFF] shadow-xl flex flex-col">
            <div className="px-4 h-12 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="text-sm font-semibold text-[#0F172A]">
                ステージ一覧 <span className="text-xs font-normal text-[#64748B]">公開中 4 · 完了 {completedCount}</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1 rounded hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
                aria-label="閉じる"
                autoFocus
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5" aria-label="カリキュラム">
              {groupedStages.map((grp) => (
                <div key={grp.group} className="space-y-1">
                  <div className="px-2 text-[11px] font-semibold text-[#64748B]">{grp.label}</div>
                  <ul className="space-y-0.5">
                    {grp.items.map((item) => {
                      const isSelected = item.id === activeStage.id;
                      const isDone = item.playable && stageProgress[item.id as PlayableStageId]?.patched;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => selectAndClose(item.id)}
                            className={`w-full text-left px-2 py-2 rounded-md flex items-start gap-2 text-xs cursor-pointer ${
                              isSelected
                                ? "bg-[#EFF6FF] text-[#0F172A] font-medium"
                                : item.playable
                                ? "text-[#0F172A] hover:bg-[#F8FAFC]"
                                : "text-[#94A3B8] hover:bg-[#F8FAFC]"
                            }`}
                          >
                            <span className="mt-0.5 shrink-0">
                              {isDone ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                              ) : item.playable ? (
                                <Circle className="w-3.5 h-3.5 text-[#94A3B8]" />
                              ) : (
                                <Lock className="w-3 h-3 text-[#CBD5E1]" />
                              )}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[11px] text-[#64748B]">
                                {item.id} · {item.cweCode}
                                {!item.playable && " · 準備中"}
                              </span>
                              <span className="block leading-snug">{item.title}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {PILOT_STAGES.includes(activeStage.id) && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
          <ScaffoldingPilot key={`h-${activeStage.id}`} id={`stage-${activeStage.id}`} part="hook" />
          <ScaffoldingPilot key={`m-${activeStage.id}`} id={`stage-${activeStage.id}`} part="middle" />
        </div>
      )}
      {activeStage.id === "0-1" && <Stage01Lab key="0-1" {...labProps("0-1")} />}
      {activeStage.id === "1-2" && <Stage12Lab key="1-2" {...labProps("1-2")} />}
      {activeStage.id === "2-1" && <Stage21IdorLab key="2-1" {...labProps("2-1")} />}
      {activeStage.id === "3-1" && <Stage31SqliLab key="3-1" {...labProps("3-1")} />}
      {PILOT_STAGES.includes(activeStage.id) && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-8">
          <ScaffoldingPilot key={`b-${activeStage.id}`} id={`stage-${activeStage.id}`} part="bridge" />
        </div>
      )}
      {!activeStage.playable && (
        <ComingSoonStageView
          stage={activeStage}
          onSelectPlayable={(id) => selectAndClose(id)}
          onOpenChallenge={onOpenChallenge}
        />
      )}
    </div>
  );
}

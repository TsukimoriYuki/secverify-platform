"use client";

import React from "react";
import { ArrowRight, ShieldCheck, X, BookOpenCheck, CheckCircle2 } from "lucide-react";
import { CURRICULUM_STAGES } from "@/data/curriculumData";
import { PlayableStageId, StageProgress } from "@/types/platform";

interface IntroBannerProps {
  stageProgress: Record<PlayableStageId, StageProgress>;
  onStartStageZero: () => void;
  onSelectStage: (stageId: string) => void;
  onDismiss: () => void;
}

export function IntroBanner({
  stageProgress,
  onStartStageZero,
  onSelectStage,
  onDismiss,
}: IntroBannerProps) {
  const stageGroups = [0, 1, 2, 3, 4].map((groupNum) => {
    const items = CURRICULUM_STAGES.filter((s) => s.stageGroup === groupNum);
    return {
      groupNum,
      label: items[0]?.stageGroupLabel ?? `Stage ${groupNum}`,
      items,
    };
  });

  const playableCompleted = (["0-1", "1-2", "2-1", "3-1"] as PlayableStageId[]).filter(
    (id) => stageProgress[id]?.patched
  ).length;

  return (
    <section
      aria-label="プラットフォーム概要とカリキュラム全体図"
      className="bg-[#F8FAFC] border-b border-slate-200"
    >
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Top Concept Statement & Actions */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#2563EB]">
                <BookOpenCheck className="w-3.5 h-3.5" strokeWidth={2} />
                <span>SECVERIFY CURRICULUM OVERVIEW</span>
              </span>
              <span className="text-slate-300">|</span>
              <span className="text-[#475569]">ログイン不要・ブラウザ完結</span>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center gap-1 text-[#059669] font-medium">
                <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2} />
                <span>防御・教育目的（ホワイトハット学習）限定</span>
              </span>
            </div>

            <h1 className="text-lg sm:text-xl font-semibold text-[#0F172A] tracking-tight">
              AI時代の開発者とセキュリティ未経験者のための、攻撃・検証・防御・AI規約化を体得する実務演習プラットフォーム
            </h1>

            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              セキュリティ未経験の <strong className="text-[#0F172A]">Stage 0（超入門）</strong> から、企業のセキュア開発・脆弱性診断・SOC/CSIRT実務に立てる <strong className="text-[#0F172A]">Stage 4</strong> まで全5段階・15カリキュラムで構成。まずは中核4ステージ（<span className="font-mono">{playableCompleted}/4</span> 完了済）をブラウザ上で実際に攻撃・修正し、次回からAIに同じ穴を書かせない <code className="font-mono text-xs bg-[#F1F5F9] px-1 py-0.5 rounded text-[#0F172A]">.cursorrules</code> まで持ち帰れます。
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onStartStageZero}
              className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Stage 0（超入門）から始める</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="h-9 w-9 rounded-md hover:bg-[#E2E8F0]/60 text-[#64748B] hover:text-[#0F172A] inline-flex items-center justify-center transition-colors cursor-pointer"
              title="導入バナーを閉じる"
              aria-label="導入バナーを閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Flat 5-Stage Roadmap Matrix (Hairline dividers only, NO Box-in-Box) */}
        <div className="border-t border-slate-200 pt-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-6 text-xs">
            {stageGroups.map((group) => (
              <div key={group.groupNum} className="space-y-2">
                <div className="font-mono text-[11px] font-semibold text-[#0F172A] pb-1.5 border-b border-slate-200">
                  Stage {group.groupNum}
                  <span className="block font-sans font-normal text-[11px] text-[#64748B] mt-0.5">
                    {group.label.split("· ")[1]}
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {group.items.map((item) => {
                    const isDone =
                      item.playable &&
                      stageProgress[item.id as PlayableStageId]?.patched;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelectStage(item.id)}
                          className="w-full text-left group flex items-start gap-1.5 py-0.5 cursor-pointer"
                        >
                          <span className="font-mono text-[10px] mt-0.5 shrink-0">
                            {isDone ? (
                              <CheckCircle2
                                className="w-3 h-3 text-[#059669]"
                                strokeWidth={2.2}
                              />
                            ) : item.playable ? (
                              <span className="text-[#2563EB] font-semibold">●</span>
                            ) : (
                              <span className="text-slate-300">○</span>
                            )}
                          </span>
                          <span
                            className={`leading-snug transition-colors ${
                              item.playable
                                ? "text-[#0F172A] group-hover:text-[#2563EB] font-medium"
                                : "text-[#64748B] group-hover:text-[#475569]"
                            }`}
                          >
                            <span className="font-mono text-[10px] text-[#64748B] mr-1">
                              {item.id}
                            </span>
                            {item.title}
                            {!item.playable && (
                              <span className="ml-1 font-mono text-[9px] text-[#94A3B8]">
                                Soon
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

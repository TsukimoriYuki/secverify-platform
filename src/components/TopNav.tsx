"use client";

import React from "react";
import {
  BookOpen,
  GitPullRequest,
  FolderCheck,
  Shield,
  Map,
  Compass,
  UserRound,
} from "lucide-react";
import { ViewTab } from "@/types/platform";

interface TopNavProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  totalScore: number;
  maxScore: number;
  learnCompletedCount: number;
  mapCompletedCount: number;
  mapTotal: number;
  prAuditCompletedCount: number;
  challengeSolvedCount: number;
  showIntroBanner: boolean;
  onToggleIntroBanner: () => void;
}

export function TopNav({
  activeTab,
  onSelectTab,
  totalScore,
  maxScore,
  learnCompletedCount,
  mapCompletedCount,
  mapTotal,
  prAuditCompletedCount,
  challengeSolvedCount,
  showIntroBanner,
  onToggleIntroBanner,
}: TopNavProps) {
  const navItems: {
    id: ViewTab;
    label: string;
    shortLabel: string;
    subLabel: string;
    counter: string;
    icon: React.ReactNode;
    allDone: boolean;
  }[] = [
    {
      id: "map",
      label: "学習マップ",
      shortLabel: "マップ",
      subLabel: "ロードマップ",
      counter: `${mapCompletedCount}/${mapTotal}`,
      icon: <Compass className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: mapCompletedCount === mapTotal,
    },
    {
      id: "learn",
      label: "Learn Lab",
      shortLabel: "演習",
      subLabel: "演習ラボ",
      counter: `${learnCompletedCount}/4`,
      icon: <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: learnCompletedCount === 4,
    },
    {
      id: "pr-audit",
      label: "Daily PR Audit",
      shortLabel: "PR監査",
      subLabel: "1行PR監査",
      counter: `${prAuditCompletedCount}/5`,
      icon: <GitPullRequest className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: prAuditCompletedCount === 5,
    },
    {
      id: "portfolio",
      label: "Challenge & Portfolio",
      shortLabel: "調査",
      subLabel: "インシデント調査・カルテ",
      counter: `${challengeSolvedCount}/3`,
      icon: <FolderCheck className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: challengeSolvedCount === 3,
    },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-12 bg-[#FFFFFF] border-b border-slate-200 flex items-center justify-between gap-2 px-3 sm:px-5 select-none">
      {/* Left: Brand & Clean Underline Navigation */}
      <div className="flex items-center gap-2 sm:gap-5 h-full min-w-0">
        <div className="flex items-center gap-2 pr-2 sm:pr-4 border-r border-slate-200 h-6 shrink-0">
          <Shield className="w-4 h-4 text-[#2563EB]" strokeWidth={2} />
          <span className="hidden sm:inline text-sm font-semibold tracking-tight text-[#0F172A]">
            SecVerify
          </span>
        </div>

        <nav className="flex items-center h-full gap-1 overflow-x-auto" aria-label="主要ビュー切り替え">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-label={`${item.label}（${item.subLabel}）`}
                className={`relative h-full px-2 sm:px-3 flex items-center gap-1.5 sm:gap-2 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "text-[#0F172A] font-semibold"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                <span className={`hidden sm:inline ${isActive ? "text-[#2563EB]" : "text-[#64748B]"}`}>
                  {item.icon}
                </span>
                <span className="hidden lg:inline">{item.label}</span>
                <span className="lg:hidden">{item.shortLabel}</span>
                <span className="text-[11px] text-[#64748B] font-normal hidden 2xl:inline">
                  {item.subLabel}
                </span>
                <span
                  className={`hidden sm:inline font-mono text-[10px] tabular-nums ${
                    item.allDone ? "text-[#059669] font-semibold" : "text-[#94A3B8]"
                  }`}
                >
                  {item.counter}
                </span>
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Right: Roadmap Toggle + Score + Handle */}
      <div className="flex items-center gap-2 sm:gap-4 text-xs shrink-0">
        <button
          type="button"
          onClick={onToggleIntroBanner}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
            showIntroBanner
              ? "bg-[#EFF6FF] text-[#2563EB]"
              : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
          }`}
        >
          <Map className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span className="hidden md:inline">このサイトについて</span>
        </button>

        <span className="h-4 w-px bg-slate-200 hidden sm:block" />

        <div
          className="flex items-baseline gap-1.5 font-mono tabular-nums"
          title={`公開中コンテンツの最大スコア: ${maxScore.toLocaleString()} pts`}
        >
          <span className="hidden sm:inline text-[11px] text-[#64748B] font-sans">スコア</span>
          <span className="font-semibold text-[#0F172A]">
            {totalScore.toLocaleString()}
          </span>
          <span className="text-[11px] text-[#64748B]">pts</span>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab("portfolio")}
          className="hidden lg:flex items-center gap-1.5 text-xs text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
          title="習得カルテ・ポートフォリオを開く"
        >
          <UserRound className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>マイカルテ</span>
        </button>
      </div>
    </header>
  );
}

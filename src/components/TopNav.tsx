"use client";

import React from "react";
import {
  BookOpen,
  GitPullRequest,
  FolderCheck,
  Shield,
  Compass,
  Home,
  Activity,
  Swords,
  Flag,
} from "lucide-react";
import { ViewTab } from "@/types/platform";
import { scrollToId } from "@/components/lp/scroll";

interface TopNavProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  totalScore: number;
  maxScore: number;
  learnCompletedCount: number;
  mapCompletedCount: number;
  mapTotal: number;
  prAuditCompletedCount: number;
  prAuditTotal: number;
  challengeSolvedCount: number;
  labDoneCount: number;
  labTotal: number;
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
  prAuditTotal,
  challengeSolvedCount,
  labDoneCount,
  labTotal,
}: TopNavProps) {
  const navItems: {
    id: ViewTab;
    label: string;
    shortLabel: string;
    counter?: string;
    icon: React.ReactNode;
    allDone?: boolean;
  }[] = [
    { id: "home", label: "ホーム", shortLabel: "ホーム", icon: <Home className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    { id: "mypage", label: "マイページ", shortLabel: "マイ", icon: <Activity className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    { id: "path", label: "クエストパス", shortLabel: "パス", icon: <Flag className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    {
      id: "map",
      label: "学習マップ",
      shortLabel: "マップ",
      counter: `${mapCompletedCount}/${mapTotal}`,
      icon: <Compass className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: mapCompletedCount === mapTotal,
    },
    {
      id: "learn",
      label: "演習ラボ",
      shortLabel: "演習",
      counter: `${learnCompletedCount}/4`,
      icon: <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: learnCompletedCount === 4,
    },
    {
      id: "pr-audit",
      label: "PR 監査",
      shortLabel: "PR監査",
      counter: `${prAuditCompletedCount}/${prAuditTotal}`,
      icon: <GitPullRequest className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: prAuditCompletedCount === prAuditTotal,
    },
    {
      id: "portfolio",
      label: "インシデント調査",
      shortLabel: "調査",
      counter: `${challengeSolvedCount}/3`,
      icon: <FolderCheck className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: challengeSolvedCount === 3,
    },
    {
      id: "sandbox",
      label: "実戦ラボ",
      shortLabel: "実戦",
      counter: `${labDoneCount}/${labTotal}`,
      icon: <Swords className="w-3.5 h-3.5" strokeWidth={1.75} />,
      allDone: labDoneCount === labTotal,
    },
  ];

  // ホーム（LP）では、導線を絞ったランディング用ヘッダーを出す。他のタブでは従来の全タブナビ
  if (activeTab === "home") {
    const links: { label: string; run: () => void }[] = [
      { label: "クエストパス", run: () => onSelectTab("path") },
      { label: "需要・到達レベル", run: () => scrollToId("market-demand") },
      { label: "実戦ラボ", run: () => onSelectTab("sandbox") },
      { label: "教材ライブラリ", run: () => onSelectTab("map") },
      { label: "マイページ", run: () => onSelectTab("mypage") },
    ];
    return (
      <header className="fixed top-0 left-0 right-0 z-50 h-12 bg-sv-0/95 backdrop-blur border-b border-white/10 flex items-center justify-between gap-2 px-3 sm:px-5 select-none">
        <div className="flex items-center gap-2 sm:gap-5 h-full min-w-0">
          <button
            type="button"
            onClick={() => onSelectTab("home")}
            className="flex items-center gap-2 pr-2 sm:pr-4 sm:border-r border-white/10 h-6 shrink-0 cursor-pointer"
            aria-label="SecVerify ホーム"
          >
            <Shield className="w-4 h-4 text-cyan-300" strokeWidth={2} />
            <span className="hidden sm:inline text-sm font-semibold tracking-tight text-zinc-100">SecVerify</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-cyan-400/15 text-cyan-300">v2.0</span>
          </button>
          <nav className="flex items-center h-full gap-0.5 overflow-x-auto dark-scroll" aria-label="ランディングのナビゲーション">
            {links.map((l) => (
              <button
                key={l.label}
                type="button"
                onClick={l.run}
                className="h-full px-2 sm:px-3 text-xs text-zinc-400 hover:text-zinc-50 transition-colors duration-100 cursor-pointer whitespace-nowrap"
              >
                {l.label}
              </button>
            ))}
          </nav>
        </div>
        <button
          type="button"
          onClick={() => onSelectTab("path")}
          className="shrink-0 h-8 px-3 sm:px-4 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-semibold cursor-pointer transition-colors duration-100"
        >
          <span className="hidden sm:inline">今すぐ始める（無料）</span>
          <span className="sm:hidden">始める</span>
        </button>
      </header>
    );
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-12 bg-sv-0 border-b border-white/10 flex items-center justify-between gap-2 px-3 sm:px-5 select-none">
      <div className="flex items-center gap-2 sm:gap-5 h-full min-w-0">
        <button
          type="button"
          onClick={() => onSelectTab("home")}
          className="flex items-center gap-2 pr-2 sm:pr-4 border-r border-white/10 h-6 shrink-0 cursor-pointer"
          aria-label="SecVerify ホーム"
        >
          <Shield className="w-4 h-4 text-emerald-400" strokeWidth={2} />
          <span className="hidden sm:inline text-sm font-semibold tracking-tight text-zinc-100">SecVerify</span>
        </button>

        <nav className="flex items-center h-full gap-0.5 overflow-x-auto dark-scroll" aria-label="主要ビュー切り替え">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative h-full px-2 sm:px-3 flex items-center gap-1.5 text-xs transition-colors duration-100 cursor-pointer whitespace-nowrap ${
                  isActive ? "text-zinc-50 font-semibold" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                <span className={`hidden md:inline ${isActive ? "text-emerald-400" : "text-zinc-500"}`}>{item.icon}</span>
                <span className="hidden lg:inline">{item.label}</span>
                <span className="lg:hidden">{item.shortLabel}</span>
                {item.counter && (
                  <span
                    className={`hidden sm:inline font-mono text-[10px] tabular-nums ${
                      item.allDone ? "text-emerald-400 font-semibold" : "text-zinc-500"
                    }`}
                  >
                    {item.counter}
                  </span>
                )}
                {isActive && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-emerald-400" />}
              </button>
            );
          })}
        </nav>
      </div>

      <div
        className="flex items-baseline gap-1.5 font-mono tabular-nums text-xs shrink-0"
        title={`公開中コンテンツの最大スコア: ${maxScore.toLocaleString()} pts`}
      >
        <span className="hidden sm:inline text-[11px] text-zinc-500 font-sans">スコア</span>
        <span className="font-semibold text-zinc-100">{totalScore.toLocaleString()}</span>
        <span className="text-[11px] text-zinc-500">pts</span>
      </div>
    </header>
  );
}

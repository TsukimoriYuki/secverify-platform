"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, CalendarDays, Activity, Home, Shield, Swords } from "lucide-react";
import { ViewTab } from "@/types/platform";

interface TopNavProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  totalScore: number;
  maxScore: number;
  /** 学習ロードマップの完了数 / 公開モジュール数 */
  mapCompletedCount: number;
  mapTotal: number;
}

/** 上部ナビは 5 タブに統一（ホーム・LP でも同じ項目）。 */
export function TopNav({ activeTab, onSelectTab, totalScore, maxScore, mapCompletedCount, mapTotal }: TopNavProps) {
  const isHome = activeTab === "home";
  // 隠し導線：v2.0 バッジを 3 秒以内に 5 回押すと、画面下に秘密のトーストを出す
  const clicks = useRef<number[]>([]);
  const [toast, setToast] = useState(false);
  const onBadgeClick = () => {
    const now = Date.now();
    clicks.current = [...clicks.current.filter((t) => now - t < 3000), now];
    if (clicks.current.length >= 5) {
      clicks.current = [];
      setToast(true);
    }
  };
  const navItems: { id: ViewTab; label: string; icon: React.ReactNode; counter?: string; allDone?: boolean }[] = [
    { id: "home", label: "ホーム", icon: <Home className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    {
      id: "learn",
      label: "学習",
      icon: <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />,
      counter: `${mapCompletedCount}/${mapTotal}`,
      allDone: mapCompletedCount === mapTotal,
    },
    { id: "practice", label: "演習", icon: <Swords className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    { id: "event", label: "イベント", icon: <CalendarDays className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    { id: "mypage", label: "マイページ", icon: <Activity className="w-3.5 h-3.5" strokeWidth={1.75} /> },
  ];

  return (
    <>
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
          <span onClick={onBadgeClick} data-v2-badge className="hidden sm:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-cyan-400/15 text-cyan-300">v2.0</span>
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
                className={`relative h-full px-1.5 sm:px-3 flex items-center gap-1.5 text-xs transition-colors duration-100 cursor-pointer whitespace-nowrap ${
                  isActive ? "text-zinc-50 font-semibold" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                <span className={`hidden md:inline ${isActive ? "text-cyan-300" : "text-zinc-500"}`}>{item.icon}</span>
                <span>{item.label}</span>
                {item.counter && (
                  <span className={`hidden sm:inline font-mono text-[10px] tabular-nums ${item.allDone ? "text-emerald-400 font-semibold" : "text-zinc-500"}`}>
                    {item.counter}
                  </span>
                )}
                {isActive && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-cyan-300" />}
              </button>
            );
          })}
        </nav>
      </div>

      {isHome ? (
        <button
          type="button"
          onClick={() => onSelectTab("learn")}
          className="shrink-0 h-8 px-3 sm:px-4 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-semibold cursor-pointer transition-colors duration-100"
        >
          <span className="hidden sm:inline">今すぐ始める（無料）</span>
          <span className="sm:hidden">始める</span>
        </button>
      ) : (
        <div className="flex items-baseline gap-1.5 font-mono tabular-nums text-xs shrink-0" title={`公開中コンテンツの最大スコア: ${maxScore.toLocaleString()} pts`}>
          <span className="hidden sm:inline text-[11px] text-zinc-500 font-sans">スコア</span>
          <span className="font-semibold text-zinc-100">{totalScore.toLocaleString()}</span>
          <span className="text-[11px] text-zinc-500">pts</span>
        </div>
      )}
    </header>
    {toast && (
      <div role="status" data-recon-toast className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] rounded-lg border border-fuchsia-400/50 bg-zinc-950/95 px-4 py-2.5 text-xs text-fuchsia-200 shadow-lg flex items-center gap-3">
        <span>🕵️ 隠し部屋の気配を見つけました…</span>
        <Link href="/shadow-lab" prefetch={false} data-shadow-link className="rounded border border-fuchsia-400/50 px-2 py-1 font-semibold hover:bg-fuchsia-400/10">/shadow-lab へ</Link>
        <button type="button" onClick={() => setToast(false)} aria-label="閉じる" className="text-zinc-400 hover:text-zinc-200 cursor-pointer">✕</button>
      </div>
    )}
    </>
  );
}

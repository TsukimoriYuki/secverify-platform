"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Code2, Network } from "lucide-react";
import { clearPendingLab, peekPendingLab } from "@/lib/appNav";
import { BURP_TOTAL, PATCH_TOTAL } from "@/lib/labProgress";
import { BrowserLabCards } from "@/components/sandbox/BrowserLabCards";
import type { LabPassInfo } from "@/components/sandbox/PatchSandboxView";

// 演習データ（攻撃ペイロード・ハンドラ・模範解答）は、タブを開いたときだけ別チャンクとして読み込む
const loading = () => <p className="py-12 text-center text-sm text-slate-400">読み込み中…</p>;
const PatchSandboxView = dynamic(() => import("@/components/sandbox/PatchSandboxView").then((m) => m.PatchSandboxView), { ssr: false, loading });
const RealLabView = dynamic(() => import("@/components/sandbox/RealLabView").then((m) => m.RealLabView), { ssr: false, loading });
const MiniBurpView = dynamic(() => import("@/components/sandbox/MiniBurpView").then((m) => m.MiniBurpView), { ssr: false, loading });

interface Props {
  onPass: (info: LabPassInfo) => void;
  onOpenStudy: (studyId: string) => void;
}

type Tab = "patch" | "burp" | "real";

export function SandboxHub({ onPass, onOpenStudy }: Props) {
  // 他の画面から「この問題へ」と遷移してきたときは、そのタブ・問題を開く（1 度だけ受け取る）
  const [pending] = useState(() => peekPendingLab());
  useEffect(() => {
    clearPendingLab();
  }, []);
  const [tab, setTab] = useState<Tab>(pending?.tab ?? "patch");
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "patch", label: `Patch Sandbox（${PATCH_TOTAL} 問）`, icon: <Code2 className="w-4 h-4" /> },
    { id: "burp", label: `ミニ Burp（${BURP_TOTAL} シナリオ）`, icon: <Network className="w-4 h-4" /> },
    { id: "real", label: "🐳 実機ラボ (PC)", icon: null },
  ];
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <header className="space-y-1">
        <h1 className="text-lg font-semibold text-[#0F172A]">実戦ラボ</h1>
        <p className="text-sm text-[#475569] leading-relaxed">
          選んで答えるだけでなく、自分の手で攻撃し、コードを直し、実際の攻撃で検証します。すべてブラウザ内で完結し、サーバーには何も送られません。
        </p>
      </header>
      {/* 実機ラボのタブには、同じカードが RealLabView の中にあるので、重複させない */}
      {tab !== "real" && <BrowserLabCards />}
      <div className="flex gap-2 border-b border-slate-200 overflow-x-auto" role="tablist" aria-label="実戦ラボの種類">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-sm font-semibold border-b-2 -mb-px cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              tab === t.id ? "border-[#2563EB] text-[#0F172A]" : "border-transparent text-slate-500 hover:text-[#0F172A]"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>
      {tab === "patch" && <PatchSandboxView onPass={onPass} onOpenStudy={onOpenStudy} initialIndex={pending?.tab === "patch" ? pending.index : 0} />}
      {tab === "real" && <RealLabView />}
      {tab === "burp" && <MiniBurpView onPass={onPass} onOpenStudy={onOpenStudy} initialIndex={pending?.tab === "burp" ? pending.index : 0} />}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Code2 } from "lucide-react";
import { PatchSandboxView, type LabPassInfo } from "@/components/sandbox/PatchSandboxView";

interface Props {
  onPass: (info: LabPassInfo) => void;
  onOpenStudy: (studyId: string) => void;
}

export function SandboxHub({ onPass, onOpenStudy }: Props) {
  const [tab, setTab] = useState<"patch">("patch");
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <header className="space-y-1">
        <h1 className="text-lg font-semibold text-[#0F172A]">実戦ラボ</h1>
        <p className="text-sm text-[#475569] leading-relaxed">
          選んで答えるだけでなく、自分の手でコードを直し、実際の攻撃ペイロードで検証します。すべてブラウザ内で完結し、サーバーには何も送られません。
        </p>
      </header>
      <div className="flex gap-2 border-b border-slate-200" role="tablist" aria-label="実戦ラボの種類">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "patch"}
          onClick={() => setTab("patch")}
          className="px-3 py-2 text-sm font-semibold border-b-2 -mb-px border-[#2563EB] text-[#0F172A] cursor-pointer inline-flex items-center gap-1.5"
        >
          <Code2 className="w-4 h-4" />
          Patch Sandbox（5 問）
        </button>
      </div>
      {tab === "patch" && <PatchSandboxView onPass={onPass} onOpenStudy={onOpenStudy} />}
    </div>
  );
}

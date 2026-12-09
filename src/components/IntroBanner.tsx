"use client";

import React from "react";
import { ArrowRight, X } from "lucide-react";

interface IntroBannerProps {
  onStartStageZero: () => void;
  onDismiss: () => void;
}

export function IntroBanner({ onStartStageZero, onDismiss }: IntroBannerProps) {
  return (
    <section aria-label="このサイトについて" className="bg-[#F8FAFC] border-b border-slate-200">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="flex-1 min-w-[16rem] text-sm text-[#0F172A]">
          脆弱なアプリを実際に攻撃し、修正を選び、その対策を AI コーディング用ルールとして持ち帰る演習です。
          <span className="text-[#64748B]">（ログイン不要・ブラウザで完結）</span>
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onStartStageZero}
            className="h-8 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            Stage 0-1 を始める <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="この案内を閉じる"
            className="p-1.5 rounded hover:bg-[#E2E8F0] text-[#64748B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

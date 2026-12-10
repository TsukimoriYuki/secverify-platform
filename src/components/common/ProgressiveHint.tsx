"use client";

import { useState } from "react";
import { Lightbulb } from "lucide-react";

export type Hint3 = readonly [string, string, string];

const STEPS = [
  { label: "ヒント 1：どこを見る？", tone: "border-sky-300/60 bg-sky-50 text-sky-950" },
  { label: "ヒント 2：どう考える？", tone: "border-amber-300/60 bg-amber-50 text-amber-950" },
  { label: "ヒント 3：合言葉・修正の方向性", tone: "border-emerald-300/60 bg-emerald-50 text-emerald-950" },
] as const;

interface Props {
  hints: Hint3;
  /** 問題が変わったら段階をリセットするためのキー（問題 ID） */
  resetKey: string;
  /** 暗い背景の画面（PR 監査・イベント）用 */
  dark?: boolean;
}

/** 1 回押すごとに 1 段階だけ開く、3 段階のヒント。段階は、この画面の中だけで覚える（保存しない）。 */
export function ProgressiveHint({ hints, resetKey, dark = false }: Props) {
  const [state, setState] = useState<{ key: string; n: number }>({ key: resetKey, n: 0 });
  const n = state.key === resetKey ? state.n : 0;
  const open = () => setState({ key: resetKey, n: Math.min(3, n + 1) });
  return (
    <div className="space-y-2" data-progressive-hint data-hint-open={n}>
      <button
        type="button"
        onClick={open}
        disabled={n >= 3}
        aria-label={`詰まったらヒントを見る（${n}/3）`}
        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
          n >= 3
            ? dark
              ? "border-white/10 text-zinc-500 cursor-default"
              : "border-slate-200 text-slate-400 cursor-default"
            : dark
              ? "border-amber-400/40 text-amber-300 hover:bg-amber-400/10 cursor-pointer"
              : "border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 cursor-pointer"
        }`}
      >
        <Lightbulb className="w-3.5 h-3.5" />
        {n >= 3 ? `💡 ヒントはすべて開きました（3/3）` : `💡 詰まったらヒントを見る（${n}/3）`}
      </button>
      {n > 0 && (
        <ol className="space-y-1.5 text-xs leading-relaxed" aria-live="polite">
          {STEPS.slice(0, n).map((s, i) => (
            <li key={s.label} data-hint-step={i + 1} className={`rounded-md border px-2.5 py-1.5 ${s.tone}`}>
              <span className="font-semibold">{s.label}：</span>
              {hints[i]}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

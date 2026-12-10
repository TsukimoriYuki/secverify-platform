"use client";

import { useMemo, useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import type { ActivityEvent } from "@/types/platform";
import { buildGuardrails, collectWeakSpots, type Guardrails } from "@/lib/weakGuardrails";
import { loadPrAuditCases } from "@/lib/prAuditLoader";
import { downloadTextFile } from "@/lib/ruleFiles";
import { CopyLabel, useCopyFeedback } from "@/components/learn/StageSharedPanels";

/** 間違えた CWE を集計し、自分のプロジェクトに貼れる「弱点特化型ガードレール」を 1 クリックで生成する */
export function WeakGuardrails({ events }: { events: ActivityEvent[] }) {
  const spots = useMemo(() => collectWeakSpots(events), [events]);
  const [result, setResult] = useState<Guardrails | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"claude" | "mdc">("claude");
  const { status, copy } = useCopyFeedback();

  const generate = async () => {
    setLoading(true);
    try {
      const cases = await loadPrAuditCases();
      setResult(buildGuardrails(spots, cases));
    } finally {
      setLoading(false);
    }
  };

  const text = result ? (tab === "claude" ? result.claudeMd : result.mdc) : "";
  const fileName = tab === "claude" ? "CLAUDE.md" : "secverify.mdc";

  return (
    <div className="rounded-lg border border-white/10 bg-sv-1 p-4 space-y-4" aria-label="弱点特化型ガードレール">
      {spots.length === 0 ? (
        <p className="text-sm text-zinc-400 leading-relaxed">
          まだ弱点は集計されていません。PR Audit で間違えたり、解答を見て復習した問題が出ると、その CWE から「あなた専用のガードレール」を作れます。
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" aria-label="弱点の CWE">
            {spots.slice(0, 8).map((s) => (
              <span key={s.cwe} className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 text-amber-200 px-2.5 py-1 text-xs">
                <span className="font-mono">{s.cwe}</span>
                <span className="text-amber-200/70">{s.categoryLabel}</span>
                <span className="font-mono text-amber-100">×{s.count}</span>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={generate}
              disabled={loading}
              className="h-9 px-4 rounded-md bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              {loading ? "生成中…" : result ? "最新の弱点で作り直す" : "ガードレールを生成"}
            </button>
            <span className="text-xs text-zinc-500">間違えた回数の多い順に、最大 8 件の CWE をルール化します。</span>
          </div>
        </>
      )}

      {result && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["claude", "CLAUDE.md（Claude Code）"],
                ["mdc", ".cursor/rules/secverify.mdc（Cursor）"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                aria-pressed={tab === k}
                className={`h-8 px-3 rounded-md text-xs font-medium cursor-pointer border ${
                  tab === k ? "bg-white/10 border-white/25 text-zinc-50" : "border-white/12 text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => copy("guardrail", text)}
              className="h-8 px-3 rounded-md border border-white/12 hover:bg-white/5 text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CopyLabel status={status.guardrail} idle={`${fileName} をコピー`} />
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(fileName, text)}
              className="h-8 px-3 rounded-md border border-white/12 hover:bg-white/5 text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              ダウンロード
            </button>
          </div>
          {tab === "mdc" && <p className="text-xs text-zinc-500">保存先: {result.mdcPath}</p>}
          {result.missing.length > 0 && <p className="text-xs text-amber-300">ルールを引けなかった CWE: {result.missing.join(", ")}</p>}
          <pre className="max-h-80 overflow-auto rounded-md bg-sv-0 border border-white/10 p-3 text-[11px] leading-relaxed text-zinc-300 dark-scroll whitespace-pre-wrap">
            {text}
          </pre>
        </div>
      )}
    </div>
  );
}

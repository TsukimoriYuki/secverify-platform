"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight } from "lucide-react";
import { PR_AUDIT_CASES } from "@/data/prAuditData";
import { AVAILABLE_MODULES } from "@/data/roadmapData";
import { FlowDiagram } from "@/components/home/FlowDiagram";
import { buildThreatTemplates, type ThreatLine } from "@/components/home/threatLog";
import type { GlobePulse } from "@/components/home/GlobeCanvas";

// WebGL は SSR 不可。ホームを離れるとこのコンポーネントごとアンマウントされ、destroy() が走る。
const GlobeCanvas = dynamic(() => import("@/components/home/GlobeCanvas"), {
  ssr: false,
  loading: () => <div className="w-full aspect-square" aria-hidden />,
});

const subscribeMotion = (cb: () => void) => {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const getMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const LEVEL_STYLE: Record<ThreatLine["level"], string> = {
  DETECTED: "text-amber-400",
  PATCHED: "text-emerald-400",
  BLOCKED: "text-sky-400",
};

const MAX_LINES = 9;

interface HomeViewProps {
  onStartAudit: () => void;
  onOpenMyPage: () => void;
  onOpenMap: () => void;
}

export function HomeView({ onStartAudit, onOpenMyPage, onOpenMap }: HomeViewProps) {
  const reduced = useSyncExternalStore(subscribeMotion, getMotion, () => false);
  const templates = useMemo(() => buildThreatTemplates(), []);
  const [lines, setLines] = useState<ThreatLine[]>(() =>
    templates.slice(0, 5).map((t, i) => ({ id: i, ...t }))
  );
  const [pulse, setPulse] = useState<GlobePulse>({ kind: "attack", n: 0 });
  const cursor = useRef(5);

  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const i = cursor.current++;
      const t = templates[(i * 7) % templates.length];
      setLines((prev) => [...prev, { id: i, ...t }].slice(-MAX_LINES));
      setPulse({ kind: t.level === "DETECTED" ? "attack" : "patch", n: i });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [reduced, templates]);

  const latest = PR_AUDIT_CASES.find((c) => !c.isSafe) ?? PR_AUDIT_CASES[0];
  const cweCount = new Set(PR_AUDIT_CASES.map((c) => c.cweCode)).size;
  const previewLines = latest.diffLines.slice(0, 12);

  return (
    <div className="bg-sv-0 text-zinc-200 min-h-[calc(100vh-48px)]">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 grid-bg pointer-events-none" aria-hidden />
        <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-14 pb-16 lg:pt-20 lg:pb-24 grid lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-6 items-center">
          <div className="space-y-7">
            <p className="font-mono text-xs text-zinc-400">
              <span className="text-emerald-400">$</span> secverify audit --daily
              <span className="caret-blink ml-0.5 text-emerald-400">▍</span>
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold tracking-tight text-zinc-50 leading-[1.12]">
              脆弱性は、
              <br />
              マージ前の 1 行で止める。
            </h1>
            <p className="text-base text-zinc-400 leading-relaxed max-w-xl">
              AI が書いたコードの PR をレビューし、危険な 1 行と差し戻す理由を指摘する。
              毎日 1 問の実践トレーニングで、実務で使えるセキュリティ観点を身につけます。
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartAudit}
                className="h-11 px-5 rounded-md bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors duration-100 cursor-pointer"
              >
                今日の PR Audit を始める
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenMyPage}
                className="h-11 px-5 rounded-md border border-white/15 hover:bg-white/5 text-sm font-medium text-zinc-100 transition-colors duration-100 cursor-pointer"
              >
                SOC マイページを見る
              </button>
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-3 pt-2 font-mono tabular-nums">
              {[
                [PR_AUDIT_CASES.length, "PR 監査の問題"],
                [cweCount, "CWE の種類"],
                [AVAILABLE_MODULES.length, "公開中の学習モジュール"],
              ].map(([n, label]) => (
                <div key={label as string} className="flex flex-col-reverse">
                  <dt className="text-xs text-zinc-500 font-sans">{label}</dt>
                  <dd className="text-2xl text-zinc-50 font-semibold">{n}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative">
            <div className="mx-auto w-full max-w-[520px]">
              <GlobeCanvas pulse={pulse} reducedMotion={reduced} />
            </div>
            {/* Threat log ticker */}
            <div
              className="relative -mt-6 sm:-mt-10 rounded-xl border border-white/10 bg-sv-1/90"
              aria-label="脅威ログ（問題データから生成）"
            >
              <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between font-mono text-[11px] text-zinc-500">
                <span>threat.log</span>
                <span>{reduced ? "static" : "live"}</span>
              </div>
              <ul className="px-3.5 py-2.5 font-mono text-[11.5px] leading-6 min-h-[13.5rem] overflow-hidden">
                {lines.map((l) => (
                  <li key={l.id} className="truncate">
                    <span className={`${LEVEL_STYLE[l.level]} font-semibold`}>[{l.level}]</span>{" "}
                    <span className="text-zinc-300">{l.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Flow */}
      <section className="border-b border-white/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-14 space-y-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">攻撃が届く前に、レビューで断つ</h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              脆弱性は、レビューを通った PR から本番に入り込みます。SecVerify では、その 1 行を自分の目で見つけ、理由を選び、修正の型までを確認します。
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-sv-1 p-4 sm:p-6 overflow-x-auto dark-scroll">
            <div className="min-w-[560px]">
              <FlowDiagram />
            </div>
          </div>
        </div>
      </section>

      {/* Real review preview with Border Beam */}
      <section className="border-b border-white/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-14 grid lg:grid-cols-[0.8fr_1.2fr] gap-8 items-center">
          <div className="space-y-3">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">本物の PR レビューと同じ画面で</h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Diff を読み、危険な行をクリックし、差し戻す理由を選びます。正解後は解説と安全な実装例、AI コーディング用ルールファイルまで持ち帰れます。
            </p>
            <button
              type="button"
              onClick={onOpenMap}
              className="text-sm text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-100"
            >
              学習マップで全体像を見る
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="relative rounded-xl bg-sv-1 border border-white/10 overflow-hidden">
            <div className="border-beam" aria-hidden />
            <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span className="truncate">{latest.filePath}</span>
              <span className="shrink-0 pl-3">
                <span className="text-emerald-400">+{latest.additions}</span>{" "}
                <span className="text-red-400">-{latest.deletions}</span>
              </span>
            </div>
            <div className="py-1.5 font-mono text-[11.5px] overflow-x-auto dark-scroll">
              {previewLines.map((l) => (
                <div key={l.lineNumber} className="flex leading-6 px-3 whitespace-pre text-zinc-300">
                  <span className="w-8 shrink-0 text-right pr-3 text-zinc-600 select-none tabular-nums">{l.lineNumber}</span>
                  <span className={`w-4 shrink-0 select-none ${l.type === "add" ? "text-emerald-400" : "text-zinc-600"}`}>
                    {l.type === "add" ? "+" : " "}
                  </span>
                  <span>{l.content || " "}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-14 flex flex-wrap items-center justify-between gap-5">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">今日の 1 問から始めましょう</h2>
          <button
            type="button"
            onClick={onStartAudit}
            className="h-11 px-5 rounded-md bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors duration-100 cursor-pointer"
          >
            今日の PR Audit を始める
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
}

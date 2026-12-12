"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight } from "lucide-react";
import { PR_AUDIT_INDEX } from "@/data/prAuditIndex";
import { AVAILABLE_MODULES } from "@/data/roadmapData";
import { HeroQuickLab } from "@/components/lp/HeroQuickLab";
import { LessonVideoPlayer } from "@/components/video/LessonVideoPlayer";
import { MarketDemand, CareerRoadmap, QuestPath, TrustSection, KitSection, ClosingCta } from "@/components/lp/LpSections";
import type { ViewTab } from "@/types/platform";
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
  onOpenTab: (tab: ViewTab) => void;
  onOpenAudit: (id: string) => void;
}

let reconHintShown = false;

export function HomeView({ onOpenTab, onOpenAudit }: HomeViewProps) {
  // 分析者向けの偵察ヒント（コンソール）。マウント時に 1 回だけ出す
  useEffect(() => {
    if (reconHintShown) return;
    reconHintShown = true;
    console.info(
      "%c[SecVerify Recon]%c DevTools を開くとは良い習慣です。QuickLab で price: -1337 を試すか、/shadow-lab を覗いてみてください。",
      "background:#0b1220;color:#22d3ee;font-weight:bold;padding:2px 6px;border-radius:3px",
      "color:#94a3b8"
    );
  }, []);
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

  const cweCount = new Set(PR_AUDIT_INDEX.map((c) => c.cweCode)).size;

  return (
    <div className="bg-sv-0 text-zinc-200 min-h-[calc(100vh-48px)]">
      {/* 1. Hero */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 grid-bg pointer-events-none" aria-hidden />
        <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-12 pb-10 lg:pt-16 lg:pb-14 grid lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-6 items-center">
          <div className="space-y-6 min-w-0">
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-2xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">
              ⚡ Cloudflare Pages 配信・外部セキュリティ監査 96/100点
            </span>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.2rem] font-semibold tracking-tight text-zinc-50 leading-[1.15]">
              20秒でハッキングし、
              <br />
              コードで防御せよ。
            </h1>
            <p className="text-base text-zinc-300 leading-relaxed max-w-xl">
              Duolingoの続けやすさ × TryHackMeの本格実戦。登録不要、今すぐ20秒で体験。
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenTab("learn")}
                className="h-11 px-5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 shadow-[0_0_24px_rgba(34,211,238,0.35)] transition-colors duration-100 cursor-pointer"
              >
                クエストパスを始める（無料）
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenTab("practice")}
                className="h-11 px-5 rounded-md border border-white/20 bg-sv-0 hover:bg-white/5 text-sm font-medium text-zinc-100 transition-colors duration-100 cursor-pointer"
              >
                実戦ラボに直行
              </button>
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-3 pt-1 font-mono tabular-nums">
              {[
                [PR_AUDIT_INDEX.length, "PR 監査の問題"],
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

          <div className="relative min-w-0">
            <div className="mx-auto w-full max-w-[460px]">
              <GlobeCanvas pulse={pulse} reducedMotion={reduced} />
            </div>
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

      {/* 1.5 紹介動画（preload="none"。再生ボタンを押すまで本体は取得しない） */}
      <section id="intro-video" className="border-b border-white/10 scroll-mt-12">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">🎬 2分でわかる SecVerify</h2>
          <div className="max-w-3xl">
            <LessonVideoPlayer videoId="00_secverify_intro" variant="card" tone="dark" />
          </div>
        </div>
      </section>

      {/* 2. 20 秒即体験 */}
      <section id="quick-lab" className="border-b border-white/10 scroll-mt-12">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10">
          <HeroQuickLab />
        </div>
      </section>

      <MarketDemand />
      <CareerRoadmap />
      <QuestPath onOpenTab={onOpenTab} onOpenAudit={onOpenAudit} />
      <TrustSection />
      <KitSection />

      <ClosingCta onOpenTab={onOpenTab} />
    </div>
  );
}

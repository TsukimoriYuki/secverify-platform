"use client";

import type { ReactNode } from "react";
import { ArrowRight, Globe, Code2, Swords, ShieldCheck, GitPullRequest, KeyRound, GraduationCap, Lock, Cpu, FileCheck2, UserX, ExternalLink } from "lucide-react";
import { SkillRadar } from "@/components/lp/SkillRadar";
import { EXTERNAL_KIT_URLS } from "@/components/lp/kitUrls";
import type { ViewTab } from "@/types/platform";

const SECTION = "border-b border-white/10 scroll-mt-12";
const WRAP = "max-w-6xl mx-auto px-5 sm:px-8 py-14";
const H2 = "text-2xl font-semibold tracking-tight text-zinc-50";

/* ---------------- 3. 市場需要 ---------------- */
export function MarketDemand() {
  const cards = [
    {
      title: "深刻な人材不足",
      body: "IT人材全体の需給ギャップ（経産省推計で2030年に最大約79万人不足）の中でも、実践的なセキュリティ人材の不足は特に深刻。守れるエンジニアの希少価値が年々高まっています。",
    },
    {
      title: "AI時代のレビュー需要急増",
      body: "AI生成コード（Vibe Coding）の普及により実装スピードが爆発した一方、混入する脆弱性をマージ前に見抜いて止められる AppSec / DevSecOps 人材の求人が急増中。",
    },
    {
      title: "単なる開発者から、AppSec人材へ",
      body: "「機能を書ける人」から「脆弱性を攻撃者視点で見抜き、安全な設計とパッチで守れる人」へ。市場価値の高い専門スキルを最短距離で習得できます。",
    },
  ];
  return (
    <section id="market-demand" className={SECTION}>
      <div className={`${WRAP} space-y-7`}>
        <h2 className={H2}>なぜ今、セキュリティエンジニアなのか？（市場需要の爆発）</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {cards.map((c, i) => (
            <div key={c.title} className="rounded-xl border border-white/10 bg-sv-1 p-5 space-y-2">
              <p className="font-mono text-xs text-cyan-300">0{i + 1}</p>
              <h3 className="text-base font-semibold text-zinc-50">{c.title}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{c.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- 4. 到達目標 ---------------- */
export function CareerRoadmap() {
  const steps = [
    { phase: "Phase 0〜2：基礎・セキュア設計レベル", body: "安全なWeb設計 / マージ前のPRコードレビューが自力でできる開発者" },
    { phase: "Phase 3〜4：脆弱性診断士・AppSecエンジニアレベル", body: "主要なCWE（SQLi, CSRF, SSRF, IDOR等）を自分で攻撃・パッチ修正・自動検証できる実践者" },
    { phase: "Phase 5・卒業：CSIRT / インシデント対応実務レベル", body: "生ログ・PCAPから攻撃を追跡し、CSIRT報告書を作成できるセキュリティ担当者" },
  ];
  return (
    <section id="career-roadmap" className={SECTION}>
      <div className={`${WRAP} space-y-7`}>
        <h2 className={H2}>このサイトをやれば、どこまで到達できるか？（到達目標・キャリアパス）</h2>
        <div className="grid lg:grid-cols-2 gap-6 items-stretch">
          <ol className="space-y-3">
            {steps.map((s, i) => (
              <li key={s.phase} className="flex gap-4 rounded-xl border border-white/10 bg-sv-1 p-5">
                <span className="shrink-0 w-8 h-8 rounded-full bg-cyan-400/15 text-cyan-300 font-mono text-sm flex items-center justify-center">{i + 1}</span>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-zinc-50">{s.phase}</h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="rounded-xl border border-cyan-400/25 bg-sv-1 p-5 space-y-3">
            <p className="text-sm text-zinc-200 leading-relaxed">
              <strong className="text-zinc-50">卒業時：検証済みスキルシート（5軸レーダーチャート）発行。</strong>{" "}
              GitHubや履歴書・職務経歴書に貼って実力を即証明可能。
            </p>
            <SkillRadar />
            <p className="text-[11px] text-zinc-500 text-center">※ 画像はサンプルです。実際の値は演習の合格実績から算出されます。</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- 5. クエストパス ---------------- */
interface QuestNode {
  icon: ReactNode;
  label: string;
  sub: string;
  boss?: "mid" | "big";
  go: { tab: ViewTab } | { audit: string };
}

export function QuestPath({ onOpenTab, onOpenAudit }: { onOpenTab: (t: ViewTab) => void; onOpenAudit: (id: string) => void }) {
  const nodes: QuestNode[] = [
    { icon: <Globe className="w-5 h-5" />, label: "Phase 0", sub: "Web基礎", go: { tab: "learn" } },
    { icon: <Code2 className="w-5 h-5" />, label: "Phase 1", sub: "クライアント防御", go: { tab: "learn" } },
    { icon: <Swords className="w-5 h-5" />, label: "中ボス", sub: "Mini Burp", boss: "mid", go: { tab: "practice" } },
    { icon: <ShieldCheck className="w-5 h-5" />, label: "中ボス", sub: "Patch Sandbox", boss: "mid", go: { tab: "practice" } },
    { icon: <GitPullRequest className="w-5 h-5" />, label: "大ボス", sub: "PR Audit #041", boss: "big", go: { audit: "041" } },
    { icon: <KeyRound className="w-5 h-5" />, label: "Phase 2", sub: "認証・認可", go: { tab: "learn" } },
    { icon: <GraduationCap className="w-5 h-5" />, label: "卒業試験", sub: "Capstone", boss: "big", go: { tab: "learn" } },
  ];
  const emoji = ["🌐", "💻", "⚔", "🛡", "👑", "🔑", "🎓"];
  return (
    <section id="quest-path" className={SECTION}>
      <div className={`${WRAP} space-y-6`}>
        <div className="space-y-2">
          <h2 className={H2}>一本道クエストパス（Phase 0 〜 Phase 5）</h2>
          <p className="text-sm text-zinc-400">講座・Mini Burp・Patch Sandbox・PR Audit・Capstone が 1 本の成長ルートでつながっています。ノードをクリックすると、その場所へ移動します。</p>
        </div>
        <div className="overflow-x-auto dark-scroll pb-3">
          <ol className="flex items-stretch min-w-max gap-0">
            {nodes.map((n, i) => (
              <li key={n.sub} className="flex items-center">
                <button
                  type="button"
                  onClick={() => ("tab" in n.go ? onOpenTab(n.go.tab) : onOpenAudit(n.go.audit))}
                  className={`w-36 rounded-xl border p-3.5 text-left space-y-1.5 cursor-pointer transition-colors ${
                    n.boss === "big"
                      ? "border-amber-400/40 bg-amber-400/5 hover:bg-amber-400/10"
                      : n.boss === "mid"
                        ? "border-orange-400/35 bg-orange-400/5 hover:bg-orange-400/10"
                        : "border-white/10 bg-sv-1 hover:bg-white/5"
                  }`}
                >
                  <span className="flex items-center gap-2 text-cyan-300" aria-hidden>
                    {n.icon}
                    <span className="text-base">{emoji[i]}</span>
                  </span>
                  <span className="block text-[11px] font-mono text-zinc-400">{n.label}</span>
                  <span className="block text-sm font-semibold text-zinc-50 leading-snug">{n.sub}</span>
                </button>
                {i < nodes.length - 1 && <ArrowRight className="w-5 h-5 mx-1.5 text-zinc-600 shrink-0" aria-hidden />}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ---------------- 6. 技術の透明性と信頼性 ---------------- */
export function TrustSection() {
  const cards = [
    { icon: <FileCheck2 className="w-5 h-5" />, title: "外部監査 96/100点", body: "Critical 0 / Major 0 の厳格ペネトレーション検証済み" },
    { icon: <Cpu className="w-5 h-5" />, title: "Blob Web Worker 隔離実行", body: "UUIDトークン認証・プロトタイプ全段ロック・500ms強制終了" },
    { icon: <Lock className="w-5 h-5" />, title: "厳格な CSP & HSTS", body: "'unsafe-eval' なし・Cloudflare Pages エッジ配信" },
    { icon: <UserX className="w-5 h-5" />, title: "登録不要・ローカル保存", body: "個人情報収集ゼロ・localStorage 完全完結" },
  ];
  return (
    <section id="trust" className={SECTION}>
      <div className={`${WRAP} space-y-6`}>
        <h2 className={H2}>技術の透明性と信頼性</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {cards.map((c) => (
            <div key={c.title} className="rounded-xl border border-white/10 bg-sv-1 p-4 space-y-2">
              <span className="text-cyan-300">{c.icon}</span>
              <h3 className="text-sm font-semibold text-zinc-50">{c.title}</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">{c.body}</p>
            </div>
          ))}
        </div>
        <p className="rounded-lg border border-white/10 bg-sv-1 px-4 py-3 text-sm text-zinc-300 leading-relaxed">
          サイバーセキュリティ・ネットワーク侵入検知分野を専攻する個人開発者が「4択暗記ではなく、実際に壊して・直して・守れる実務力」を鍛えるために設計。
        </p>
      </div>
    </section>
  );
}

/* ---------------- 7. 上級者向け拡張教材（BOOTH） ---------------- */
export function KitSection() {
  const kits = [
    { key: "dockerLab" as const, title: "ローカル Docker 実戦ラボキット", body: "手元の PC で Burp Suite / tshark 実機演習ができる脆弱環境一式。" },
    { key: "aiGuardrails" as const, title: "実務プロ仕様 AI ガードレール集", body: "Next.js / Prisma / AWS 別の CLAUDE.md & .cursor/rules テンプレート。" },
    { key: "csirtPack" as const, title: "CSIRT インシデント対応演習パック", body: "生PCAP / ログ / 経営層・技術者向け報告書テンプレート。" },
  ];
  return (
    <section id="kits" className={SECTION}>
      <div className={`${WRAP} space-y-6`}>
        <div className="space-y-2">
          <h2 className={H2}>上級者向け拡張教材（BOOTH）</h2>
          <p className="text-sm text-zinc-400">ブラウザ無料本編を終えた人向けのステップアップ教材です。本編の学習・バッジ獲得に購入は必要ありません。</p>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          {kits.map((k) => {
            const url = EXTERNAL_KIT_URLS[k.key];
            return (
              <div key={k.key} className="rounded-xl border border-white/10 bg-sv-1 p-5 flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-zinc-50">{k.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed flex-1">{k.body}</p>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm text-cyan-300 hover:text-cyan-200"
                  >
                    BOOTH で見る
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span className="text-xs text-zinc-500">近日公開</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** LP 最下部の最終クロージング CTA */
export function ClosingCta({ onOpenTab }: { onOpenTab: (t: ViewTab) => void }) {
  return (
    <section id="closing-cta" className="scroll-mt-12">
      <div className="max-w-4xl mx-auto px-5 sm:px-8 py-16">
        <div className="rounded-2xl border border-cyan-400/40 bg-gradient-to-br from-cyan-400/10 to-transparent px-6 py-10 sm:px-10 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-50">まずは今日、3 分だけ試してみよう。</h2>
          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-2xl mx-auto">
            登録不要・完全無料。日常のたとえ話から始めて、自分のペースで実戦スキルまで身につけられます。
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenTab("learn")}
              className="h-12 px-6 rounded-md bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 shadow-[0_0_24px_rgba(34,211,238,0.35)] transition-colors duration-100 cursor-pointer"
            >
              学習を始める（無料）
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenTab("practice")}
              className="h-12 px-6 rounded-md border border-white/20 bg-sv-0 hover:bg-white/5 text-sm font-medium text-zinc-100 transition-colors duration-100 cursor-pointer"
            >
              演習ラボを見る
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ClipboardCopy, Printer } from "lucide-react";
import { SkillRadar } from "@/components/lp/SkillRadar";
import type { ProgressSnapshot } from "@/lib/activity";
import { displayStreak, useHabit } from "@/lib/habitEngine";
import { BURP_TOTAL, PATCH_TOTAL, useLabProgress } from "@/lib/labProgress";
import { INCIDENT_CASE_INDEX } from "@/data/labIndex";
import { useEventBadges, type EventBadges } from "@/lib/eventProgress";
import { secretBadges, useRecon } from "@/lib/reconProgress";
import { realLabLines, useRealLab } from "@/lib/realLabProgress";
import { sqlLabLines, useSqlLab } from "@/lib/sqlLabProgress";
import { cliLabLines, useCliLab } from "@/lib/cliLabProgress";
import { pcapLabLines, usePcapLab } from "@/lib/pcapLabProgress";
import { buildSkillMarkdown, computeSkillSheet, type SkillSheet } from "@/lib/skillMetrics";

interface Props {
  snapshot: ProgressSnapshot;
  studyPassed: string[];
  streakDays: number;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** マイページの「検証済みスキルシート」。5 軸は保存済みの実績だけから算出し、Markdown コピーと印刷（A4 1 枚）に対応する。 */
export function SkillSheetSection({ snapshot, studyPassed, streakDays }: Props) {
  const habit = useHabit();
  const labs = useLabProgress();
  const badges = useEventBadges();
  const secret = [...secretBadges(useRecon()), ...realLabLines(useRealLab()), ...sqlLabLines(useSqlLab()), ...cliLabLines(useCliLab()), ...pcapLabLines(usePcapLab())];
  const sheet = useMemo(() => computeSkillSheet({ snapshot, habit, labs, badges, studyPassed }, Math.max(streakDays, displayStreak(habit))), [snapshot, habit, labs, badges, studyPassed, streakDays]);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const [preview, setPreview] = useState(false);
  const [printing, setPrinting] = useState(false);

  const copy = async () => {
    const md = buildSkillMarkdown(sheet, badges, new Date(), secret);
    try {
      await navigator.clipboard.writeText(md);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    window.setTimeout(() => setCopied("idle"), 2500);
  };

  // 印刷：専用のシートを body 直下へ出し、印刷 CSS で他を隠してから window.print() を呼ぶ
  useEffect(() => {
    if (!printing) return;
    document.body.dataset.printSheet = "1";
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const t = window.setTimeout(() => window.print(), 150);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("afterprint", done);
      delete document.body.dataset.printSheet;
    };
  }, [printing]);

  const c = sheet.counts;
  const badgeList = Object.entries(badges).sort((a, b) => b[1].at.localeCompare(a[1].at));

  return (
    <section className="space-y-3" aria-label="検証済みスキルシート" data-testid="skill-sheet">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">検証済みスキルシート</h2>
          <p className="text-[11px] text-zinc-500">実際に解いた記録だけから算出。履歴書・職務経歴書・GitHub プロフィールに使えます。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={copy} data-testid="skill-copy" className="h-9 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-sv-1 px-3 text-xs font-semibold text-zinc-100 hover:bg-white/5 cursor-pointer">
            {copied === "ok" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
            {copied === "ok" ? "コピーしました" : copied === "fail" ? "コピーできませんでした" : "📋 Markdown をコピー"}
          </button>
          <button type="button" onClick={() => setPreview((v) => !v)} aria-pressed={preview} data-testid="skill-preview" className="h-9 rounded-md border border-white/15 bg-sv-1 px-3 text-xs font-semibold text-zinc-100 hover:bg-white/5 cursor-pointer">
            A4 プレビュー
          </button>
          <button type="button" onClick={() => setPrinting(true)} data-testid="skill-print" className="h-9 inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 cursor-pointer">
            <Printer className="h-3.5 w-3.5" />
            印刷 / PDF 保存
          </button>
        </div>
      </div>

      <div className="grid gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 md:grid-cols-[minmax(0,320px)_1fr]">
        <div className="bg-sv-1 p-4">
          <SkillRadar values={sheet.axes.map((a) => a.score)} label="現在の実力値を反映した 5 軸スキルレーダー" />
          <p className="mt-2 text-center text-xs text-zinc-400">
            到達レベル：<span data-testid="skill-rank" className="font-semibold text-cyan-300">{sheet.rank.label}</span>
          </p>
          {sheet.rank.next && <p className="mt-1 text-center text-[11px] text-zinc-500">次：{sheet.rank.next}</p>}
        </div>
        <ul className="bg-sv-1 divide-y divide-white/10" data-testid="skill-axes">
          {sheet.axes.map((a) => (
            <li key={a.label} className="px-4 py-3" data-axis={a.label}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-zinc-100">{a.label}</span>
                <span className="font-mono text-sm tabular-nums text-cyan-300" data-score>{pct(a.score)}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-cyan-400" style={{ width: pct(a.score) }} /></div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">{a.evidence.join("　／　")}</p>
              <p className="text-[10px] text-zinc-600">算出：{a.formula}</p>
            </li>
          ))}
        </ul>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 text-center sm:grid-cols-4">
        <Fact label="連続ストリーク" value={`${sheet.streak} 日`} />
        <Fact label="Mini Burp / Patch" value={`${c.burp}/${BURP_TOTAL} ・ ${c.patch}/${PATCH_TOTAL}`} />
        <Fact label="PR Audit" value={`${c.prPassed}/${c.prTotal}`} />
        <Fact label="Capstone" value={c.capstone ? "合格" : "未合格"} />
      </dl>
      <div className="rounded-md border border-white/10 bg-sv-1 p-3 text-xs text-zinc-400">
        獲得バッジ：{badgeList.length + secret.length === 0 ? "まだありません" : [...badgeList.map(([, b]) => `🏅 ${b.badgeTitle}（${b.roundLabel}）`), ...secret].join("　")}
      </div>

      {preview && (
        <div className="overflow-x-auto rounded-md border border-white/10 bg-zinc-300 p-3" data-testid="skill-a4-preview">
          <div className="mx-auto" style={{ width: "210mm", maxWidth: "100%" }}>
            <PrintSheet sheet={sheet} badges={badges} secret={secret} />
          </div>
        </div>
      )}
      {printing && createPortal(<div id="skill-sheet-print"><PrintSheet sheet={sheet} badges={badges} secret={secret} /></div>, document.body)}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-sv-1 px-3 py-2">
      <dt className="text-[10px] text-zinc-500">{label}</dt>
      <dd className="font-mono text-sm tabular-nums text-zinc-100">{value}</dd>
    </div>
  );
}

/** 白背景・A4 1 枚に収まる印刷用レイアウト（画面のプレビューにも同じものを使う） */
function PrintSheet({ sheet, badges, secret }: { sheet: SkillSheet; badges: EventBadges; secret: string[] }) {
  const c = sheet.counts;
  const list = Object.entries(badges).sort((a, b) => b[1].at.localeCompare(a[1].at));
  return (
    <article className="skill-sheet-a4 bg-white text-[#0F172A] p-[10mm] text-[11px] leading-snug" style={{ minHeight: "270mm" }}>
      <header className="flex items-end justify-between border-b-2 border-[#0F172A] pb-2">
        <div>
          <h1 className="text-lg font-bold">SecVerify 検証済みスキルシート</h1>
          <p className="text-[10px] text-slate-600">実際の学習・演習クリア実績のみから算出</p>
        </div>
        <div className="text-right text-[10px] text-slate-600">
          <p>発行日 {today()}</p>
          <p className="text-sm font-bold text-[#0F172A]">{sheet.rank.label}</p>
        </div>
      </header>
      <div className="mt-3 grid grid-cols-[62mm_1fr] items-center gap-4">
        <SkillRadar values={sheet.axes.map((a) => a.score)} light label="5 軸スキルレーダー" />
        <table className="w-full border-collapse text-[10.5px]">
          <thead>
            <tr className="border-b border-slate-400 text-left text-slate-600"><th className="py-1 font-semibold">軸</th><th className="py-1 text-right font-semibold">スコア</th><th className="py-1 pl-3 font-semibold">根拠</th></tr>
          </thead>
          <tbody>
            {sheet.axes.map((a) => (
              <tr key={a.label} className="border-b border-slate-200 align-top">
                <td className="py-1 font-semibold">{a.label}</td>
                <td className="py-1 text-right font-mono">{pct(a.score)}</td>
                <td className="py-1 pl-3 text-slate-700">{a.evidence.join(" / ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mt-4 border-b border-slate-300 pb-0.5 text-xs font-bold">クリア済みの実戦ラボ</h2>
      <ul className="mt-1 grid grid-cols-2 gap-x-6 gap-y-0.5">
        <li>Mini Burp：{c.burp}/{BURP_TOTAL} シナリオ</li>
        <li>Patch Sandbox：{c.patch}/{PATCH_TOTAL} 問</li>
        <li>インシデント調査：{c.incident}/{INCIDENT_CASE_INDEX.length} ケース</li>
        <li>PR Audit：{c.prPassed}/{c.prTotal} 問</li>
        <li>Capstone：{c.capstone ? "合格" : "未合格"}</li>
        <li>講座（理解度チェック）：{c.modulesDone} 章完了</li>
        <li>連続ストリーク：{sheet.streak} 日</li>
      </ul>
      <h2 className="mt-4 border-b border-slate-300 pb-0.5 text-xs font-bold">獲得バッジ</h2>
      <ul className="mt-1 space-y-0.5">
        {list.length + secret.length === 0 && <li className="text-slate-500">（まだありません）</li>}
        {secret.map((t) => <li key={t}>{t}</li>)}
        {list.map(([id, b]) => <li key={id}>🏅 {b.badgeTitle}（{b.roundLabel}・{b.at.slice(0, 10)}）</li>)}
      </ul>
      <h2 className="mt-4 border-b border-slate-300 pb-0.5 text-xs font-bold">スコアの算出方法</h2>
      <ul className="mt-1 space-y-0.5 text-[10px] text-slate-700">
        {sheet.axes.map((a) => <li key={a.label}>{a.label}：{a.formula}</li>)}
      </ul>
      <p className="mt-4 text-[9px] text-slate-500">本シートは、このブラウザに保存された SecVerify の実際の学習・演習記録のみから生成されています。</p>
    </article>
  );
}

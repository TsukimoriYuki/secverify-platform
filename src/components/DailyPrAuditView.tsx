"use client";

import React, { useMemo, useState } from "react";
import {
  GitPullRequest,
  FileCode2,
  CheckCircle2,
  XCircle,
  Share2,
  RotateCcw,
  ExternalLink,
  Download,
  Search,
} from "lucide-react";
import { PR_AUDIT_CASES } from "@/data/prAuditData";
import { AVAILABLE_MODULES } from "@/data/roadmapData";
import { PrAuditCase, PrAuditReasonOption, PrAuditState } from "@/types/platform";
import { SKILL_CATEGORIES, cweCategory, type SkillCategoryId } from "@/lib/activity";
import { buildOgImagePath, buildXIntentUrl } from "@/lib/share";
import { CopyLabel, useCopyFeedback } from "@/components/learn/StageSharedPanels";
import { buildClaudeMd, buildMdcRule, downloadTextFile, mdcPath } from "@/lib/ruleFiles";
import { ProgressiveHint } from "@/components/common/ProgressiveHint";
import { prAuditHints } from "@/lib/prHints";
import { PracticePilotPanel } from "@/components/scaffolding/PracticePilotPanel";

/** 問題IDから決まる固定の並び順（毎回同じ位置に正解が来ないように） */
function seededOrder<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function ruleSourceFor(c: PrAuditCase) {
  return {
    slug: `${c.cweCode.toLowerCase()}-${c.cweShort.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`.replace(/-+$/, ""),
    title: c.cursorRuleTitle,
    cweCode: c.cweCode,
    markdown: c.cursorRuleMarkdown,
  };
}


/** 最小限のシンタックス色（装飾ではなく可読性のため。彩度は低め） */
const TOKEN = /(\/\/.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b(?:const|let|var|await|async|return|if|else|import|from|export|function|new|throw|try|catch|for|of|type|interface)\b)/;

function highlight(code: string): React.ReactNode[] {
  return code.split(TOKEN).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith("//")) return <span key={i} className="text-zinc-500">{part}</span>;
    if (/^["'`]/.test(part)) return <span key={i} className="text-amber-300/90">{part}</span>;
    return <span key={i} className="text-sky-300">{part}</span>;
  });
}

/** 解説のメディアスロット。diagramUrl / videoUrl が無ければ攻撃→防御の簡易フロー図にフォールバック */
function ExplanationMedia({ c }: { c: PrAuditCase }) {
  if (c.videoUrl) {
    return (
      <video src={c.videoUrl} controls preload="none" className="w-full rounded-md border border-white/10 bg-black" />
    );
  }
  if (c.diagramUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={c.diagramUrl} alt={`${c.cweCode} の解説図`} className="w-full rounded-md border border-white/10" />;
  }
  const nodes = [
    { label: "攻撃入力", sub: c.cweShort, tone: "#F87171" },
    { label: `L${c.vulnerableLineNumber}`, sub: "未対策の行", tone: "#FBBF24" },
    { label: "安全な実装", sub: "検証・制約", tone: "#34D399" },
  ];
  return (
    <svg viewBox="0 0 480 72" className="w-full h-auto rounded-md border border-white/10 bg-sv-0" role="img" aria-label="攻撃から防御までの流れ">
      {nodes.map((n, i) => (
        <g key={n.label}>
          <rect x={8 + i * 160} y="12" width="144" height="48" rx="6" fill="#0C0F14" stroke="rgb(255 255 255 / 0.14)" />
          <rect x={8 + i * 160} y="12" width="3" height="48" fill={n.tone} />
          <text x={22 + i * 160} y="33" fontSize="12" fontWeight="600" fill="#E4E4E7">{n.label}</text>
          <text x={22 + i * 160} y="49" fontSize="10" fill="#A1A1AA">{n.sub.length > 18 ? `${n.sub.slice(0, 17)}…` : n.sub}</text>
          {i < 2 && <path d={`M${154 + i * 160} 36 h12`} stroke="#71717A" strokeWidth="1.5" />}
        </g>
      ))}
    </svg>
  );
}

interface DailyPrAuditViewProps {
  /** シェアリンク（/?audit=041）からの着地時に最初に開く監査ID */
  initialAuditId?: string | null;
  /** マイページなど外部からの「この問題を開く」要求（n が変わるたびに有効） */
  jumpRequest?: { id: string; n: number } | null;
  prAudits: Record<string, PrAuditState>;
  onUpdatePrAudit: (auditId: string, next: PrAuditState) => void;
  onCompletePrAudit: (auditCase: PrAuditCase) => void;
  /** 関連する教育モジュール（30 分授業）を開く */
  onOpenStudy?: (studyId: string) => void;
}

/** どの問題にも出す「脆弱性なし」の選択肢。安全な PR（isSafe）では、データ側の lgtm が正解になる */
const LGTM_DECOY: PrAuditReasonOption = {
  id: "__lgtm__",
  cwe: "LGTM",
  label: "脆弱性なし: 差し戻さず Approve（LGTM）する",
  description: "このPRには、差し戻すべき脆弱性はない。",
  isCorrect: false,
  whyWrong: "このコードには、実際に悪用できる脆弱性があります。承認（Approve）すると、そのまま本番に入ります。",
};
const isLgtmId = (id: string | null | undefined) => id === "lgtm" || id === "__lgtm__";

const EMPTY_STATE: PrAuditState = {
  selectedLine: null,
  selectedReasonId: null,
  submitted: false,
  passed: false,
};

export function DailyPrAuditView({
  initialAuditId,
  jumpRequest,
  prAudits,
  onUpdatePrAudit,
  onCompletePrAudit,
  onOpenStudy,
}: DailyPrAuditViewProps) {
  const [selectedAuditOverride, setSelectedAuditId] = useState<string | null>(null);
  const [handledJump, setHandledJump] = useState(0);
  if (jumpRequest && jumpRequest.n !== handledJump) {
    setHandledJump(jumpRequest.n);
    setSelectedAuditId(jumpRequest.id);
  }
  const selectedAuditId = selectedAuditOverride ?? initialAuditId ?? PR_AUDIT_CASES[0].id;
  const { status: copyStatus, copy } = useCopyFeedback();

  const activeCase =
    PR_AUDIT_CASES.find((c) => c.id === selectedAuditId) ?? PR_AUDIT_CASES[0];
  const state = prAudits[activeCase.id] ?? EMPTY_STATE;
  const files = activeCase.files ?? [{ path: activeCase.filePath, diffLines: activeCase.diffLines }];
  const [view, setView] = useState<{ id: string; idx: number }>({ id: "", idx: 0 });
  const fileIdx = view.id === activeCase.id && view.idx < files.length ? view.idx : 0;
  const activeFile = files[fileIdx];
  const isSafe = Boolean(activeCase.isSafe);

  const selectedFileIdx = state.selectedFile ?? 0;
  const selectedLineObj = state.selectedLine
    ? files[selectedFileIdx]?.diffLines.find((l) => l.lineNumber === state.selectedLine)
    : null;
  const seeded = seededOrder(activeCase.reasonOptions, `pr-${activeCase.id}`); // 4 件程度なので毎回計算で十分
  const orderedReasons = isSafe ? seeded : [...seeded, LGTM_DECOY];
  const selectedReasonObj: PrAuditReasonOption | null | undefined = state.selectedReasonId
    ? orderedReasons.find((r) => r.id === state.selectedReasonId)
    : null;
  const acceptedLines = activeCase.acceptedLines ?? [activeCase.vulnerableLineNumber];
  const lineCorrect = state.selectedLine !== null && selectedFileIdx === 0 && acceptedLines.includes(state.selectedLine);
  const reasonCorrect = Boolean(selectedReasonObj?.isCorrect);
  const approving = isLgtmId(state.selectedReasonId);
  // 安全な PR は「行」を選ばず、判断（Approve）だけで答える。LGTM を選ぶときも行は不要
  const canSubmit = Boolean(state.selectedReasonId) && (isSafe || approving || Boolean(state.selectedLine));
  const relatedModule = activeCase.relatedModuleId
    ? AVAILABLE_MODULES.find((m) => m.target?.kind === "study" && m.target.id === activeCase.relatedModuleId)
    : undefined;
  const revealed = state.passed || Boolean(state.answerRevealed);
  const reviewOnly = state.passed && Boolean(state.answerRevealed);
  const ruleSource = ruleSourceFor(activeCase);

  // ---- 一覧の絞り込み（ID/キーワード検索・カテゴリ・未解答のみ） ----
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SkillCategoryId | "all">("all");
  const [unsolvedOnly, setUnsolvedOnly] = useState(false);
  const [kind, setKind] = useState<"all" | "safe" | "vuln">("all");
  const [multiOnly, setMultiOnly] = useState(false);
  const filteredCases = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, "");
    return PR_AUDIT_CASES.filter((c) => {
      if (category !== "all" && cweCategory(c.cweCode) !== category) return false;
      if (unsolvedOnly && prAudits[c.id]?.passed) return false;
      if (kind === "safe" && !c.isSafe) return false;
      if (kind === "vuln" && c.isSafe) return false;
      if (multiOnly && !(c.files && c.files.length > 1)) return false;
      if (!q) return true;
      return [c.id, c.cweCode, c.cweShort, c.prTitle, c.filePath, c.prNumber]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [query, category, unsolvedOnly, kind, multiOnly, prAudits]);
  const filtering = query.trim() !== "" || category !== "all" || unsolvedOnly || kind !== "all" || multiOnly;

  const passedTotalCount = PR_AUDIT_CASES.filter((c) => prAudits[c.id]?.passed).length;

  const ogPath = buildOgImagePath({ kind: "audit", auditId: activeCase.id });

  const handleSelectLine = (lineNumber: number) => {
    if (state.passed) return;
    onUpdatePrAudit(activeCase.id, {
      ...state,
      selectedLine: lineNumber,
      selectedFile: fileIdx,
      submitted: false,
    });
  };

  const handleSelectReason = (reasonId: string) => {
    if (state.passed) return;
    onUpdatePrAudit(activeCase.id, {
      ...state,
      selectedReasonId: reasonId,
      submitted: false,
    });
  };

  const handleRequestChanges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    // 安全な PR は判断（LGTM）だけで採点。脆弱な PR で LGTM を選ぶのは「見逃し」で不正解
    const passed = isSafe ? reasonCorrect : approving ? false : lineCorrect && reasonCorrect;

    onUpdatePrAudit(activeCase.id, {
      ...state,
      submitted: true,
      passed,
    });

    if (passed) {
      onCompletePrAudit(activeCase);
    }
  };

  const handleRetry = () => {
    // 解答を見たかどうかは選び直しても保持する（復習扱いの判定に使う）
    onUpdatePrAudit(activeCase.id, { ...EMPTY_STATE, answerRevealed: state.answerRevealed });
  };


  const ghostBtn =
    "h-8 px-3 rounded-md border border-white/12 hover:bg-white/5 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-100";

  return (
    <div className="min-h-[calc(100vh-48px)] bg-sv-0 text-zinc-200">
      {/* アーカイブ選択（ファイルタブ風） */}
      <div className="bg-sv-1 border-b border-white/10">
        {/* 絞り込み: 70 問から目的の問題へすぐ移動できるように */}
        <div className="max-w-[1500px] mx-auto px-3 sm:px-5 py-2 flex flex-wrap items-center gap-2 border-b border-white/[0.06]">
          <label className="relative flex-1 min-w-[10rem] sm:flex-none sm:w-64">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={2} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ID・CWE・キーワードで検索"
              aria-label="PR 監査をキーワードまたは ID で検索"
              className="w-full h-8 pl-8 pr-2 rounded-md bg-sv-0 border border-white/12 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-sky-400/60"
            />
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as SkillCategoryId | "all")}
            aria-label="カテゴリで絞り込み"
            className="h-8 px-2 rounded-md bg-sv-0 border border-white/12 text-xs text-zinc-200 focus:outline-none focus:border-sky-400/60 cursor-pointer"
          >
            <option value="all">すべてのカテゴリ</option>
            {SKILL_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as "all" | "safe" | "vuln")}
            aria-label="問題の種類で絞り込み"
            className="h-8 px-2 rounded-md bg-sv-0 border border-white/12 text-xs text-zinc-200 focus:outline-none focus:border-sky-400/60 cursor-pointer"
          >
            <option value="all">すべての種類</option>
            <option value="vuln">脆弱性ありのみ</option>
            <option value="safe">LGTM（問題なし）のみ</option>
          </select>
          <label className="inline-flex items-center gap-1.5 h-8 px-2 text-xs text-zinc-300 cursor-pointer select-none">
            <input type="checkbox" checked={multiOnly} onChange={(e) => setMultiOnly(e.target.checked)} className="accent-sky-400" />
            複数ファイルPRのみ
          </label>
          <label className="inline-flex items-center gap-1.5 h-8 px-2 text-xs text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={unsolvedOnly}
              onChange={(e) => setUnsolvedOnly(e.target.checked)}
              className="accent-sky-400"
            />
            未解答のみ
          </label>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums" aria-live="polite">
            {filteredCases.length} / {PR_AUDIT_CASES.length} 件
          </span>
          {filtering && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("all");
                setUnsolvedOnly(false);
                setKind("all");
                setMultiOnly(false);
              }}
              className="h-8 px-2 text-xs text-sky-300 hover:text-sky-200 cursor-pointer"
            >
              条件をクリア
            </button>
          )}
        </div>
        <div className="max-w-[1500px] mx-auto px-3 sm:px-5 flex items-center justify-between gap-4 overflow-x-auto dark-scroll">
          <div className="flex items-center h-10">
            {filteredCases.length === 0 && (
              <span className="px-3 text-xs text-zinc-500">条件に合う問題がありません。</span>
            )}
            {filteredCases.map((item) => {
              const isSelected = item.id === activeCase.id;
              const isPassed = Boolean(prAudits[item.id]?.passed);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedAuditId(item.id)}
                  className={`relative h-full px-3 flex items-center gap-1.5 text-xs whitespace-nowrap transition-colors duration-100 cursor-pointer ${
                    isSelected ? "text-zinc-50 bg-sv-0" : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  <span className="font-mono">#{item.id}</span>
                  <span className="text-[11px] font-mono text-zinc-500 hidden sm:inline">{item.cweCode}</span>
                  {item.isSafe && <span className="text-[10px] font-mono px-1 rounded bg-emerald-400/15 text-emerald-300">LGTM?</span>}
                  {item.files && item.files.length > 1 && <span className="text-[10px] font-mono px-1 rounded bg-sky-400/15 text-sky-300">{item.files.length}files</span>}
                  {isPassed && (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${prAudits[item.id]?.answerRevealed ? "text-zinc-500" : "text-emerald-400"}`}
                      strokeWidth={2}
                      aria-label={prAudits[item.id]?.answerRevealed ? "復習済み（加点なし）" : "自力で正解"}
                    />
                  )}
                  {isSelected && <span className="absolute top-0 left-0 right-0 h-px bg-sky-400" />}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[11px] text-zinc-500 whitespace-nowrap shrink-0 tabular-nums">
            完了 {passedTotalCount}/{PR_AUDIT_CASES.length}
          </span>
        </div>
      </div>

      {/* PR ヘッダ */}
      <div className="border-b border-white/10">
        <div className="max-w-[1500px] mx-auto px-4 sm:px-5 py-4 space-y-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-lg font-semibold text-zinc-50 tracking-tight">{activeCase.prTitle}</h1>
            <span className="font-mono text-base text-zinc-500">{activeCase.prNumber}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-zinc-400">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-medium ${
                state.passed ? "bg-red-400/12 text-red-300" : "bg-emerald-400/12 text-emerald-300"
              }`}
            >
              <GitPullRequest className="w-3.5 h-3.5" strokeWidth={2} />
              <span>{state.passed ? "Changes requested" : "Open"}</span>
            </span>
            <span>
              <strong className="font-mono text-zinc-200">{activeCase.author}</strong> wants to merge 1 commit into{" "}
              <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-200">{activeCase.targetBranch}</code> from{" "}
              <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-200">{activeCase.sourceBranch}</code>
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              {activeCase.auditNumber} · {activeCase.dateLabel} · +{activeCase.points} pts
            </span>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed max-w-4xl">{activeCase.description}</p>
          {!state.submitted && <ProgressiveHint dark hints={prAuditHints(activeCase)} resetKey={activeCase.id} />}
        </div>
      </div>

      {/* 2 ペイン: 左 Diff エディタ / 右 監査パネル */}
      <div className="max-w-[1500px] mx-auto lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(380px,1fr)] lg:items-start">
        {/* Diff editor */}
        <section className="min-w-0 border-b lg:border-b-0 lg:border-r border-white/10">
          <div className="flex items-center justify-between gap-3 px-4 h-10 bg-sv-1 border-b border-white/10 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FileCode2 className="w-4 h-4 text-zinc-500 shrink-0" strokeWidth={1.75} />
              <span className="font-mono text-zinc-200 truncate">{activeFile.path}</span>
            </div>
            <span className="font-mono text-[11px] shrink-0 tabular-nums">
              <span className="text-emerald-400">+{fileIdx === 0 ? activeCase.additions : activeFile.diffLines.length}</span>{" "}
              <span className="text-red-400">-{fileIdx === 0 ? activeCase.deletions : 0}</span>
            </span>
          </div>
          {files.length > 1 && (
            <div className="flex overflow-x-auto bg-sv-1/80 border-b border-white/10 dark-scroll" role="tablist" aria-label="変更ファイル">
              {files.map((f, i) => (
                <button
                  key={f.path}
                  type="button"
                  role="tab"
                  aria-selected={i === fileIdx}
                  onClick={() => setView({ id: activeCase.id, idx: i })}
                  className={`px-3 h-8 text-[11px] font-mono whitespace-nowrap cursor-pointer border-r border-white/10 ${
                    i === fileIdx ? "text-zinc-50 bg-sv-0" : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {f.path.split("/").pop()}
                  {state.selectedLine && selectedFileIdx === i ? <span className="ml-1 text-sky-300">●</span> : null}
                </button>
              ))}
            </div>
          )}
          <div className="px-4 py-1.5 border-b border-white/10 flex items-center justify-between gap-3 text-[11px] font-mono text-zinc-500 bg-sv-1/60">
            <span className="truncate">{fileIdx === 0 ? activeCase.hunkHeader : `@@ -0,0 +1,${activeFile.diffLines.length} @@`}</span>
            <span className="shrink-0">
              {state.selectedLine ? `L${state.selectedLine} 選択中${files.length > 1 ? `（${files[selectedFileIdx]?.path.split("/").pop()}）` : ""}` : isSafe ? "全ファイルを読んで判断" : "危険な行をクリック"}
            </span>
          </div>

          <div className="overflow-x-auto py-1 font-mono text-[12.5px] dark-scroll">
            {activeFile.diffLines.map((line) => {
              const isSelected = state.selectedLine === line.lineNumber && selectedFileIdx === fileIdx;
              const showCorrect = revealed && !isSafe && fileIdx === 0 && acceptedLines.includes(line.lineNumber);
              let bg = line.type === "add" ? "bg-emerald-400/[0.07]" : line.type === "remove" ? "bg-red-400/[0.08]" : "";
              if (isSelected) bg = "bg-sky-400/[0.16]";
              if (showCorrect) bg = "bg-red-400/[0.16]";
              const bar = showCorrect ? "bg-red-400" : isSelected ? "bg-sky-400" : "bg-transparent";
              return (
                <button
                  key={line.lineNumber}
                  type="button"
                  onClick={() => handleSelectLine(line.lineNumber)}
                  aria-pressed={isSelected}
                  className={`group w-full min-w-max text-left flex items-stretch leading-6 whitespace-pre text-zinc-300 transition-colors duration-100 ${
                    state.passed ? "cursor-default" : "cursor-pointer hover:bg-white/[0.05]"
                  } ${bg}`}
                >
                  <span className={`w-[3px] shrink-0 ${bar}`} />
                  <span className="w-9 text-right pr-2 text-zinc-600 select-none tabular-nums shrink-0">{line.oldLineNumber ?? ""}</span>
                  <span className={`w-9 text-right pr-3 select-none tabular-nums shrink-0 ${isSelected ? "text-zinc-200" : "text-zinc-500"}`}>
                    {line.lineNumber}
                  </span>
                  <span className={`w-4 select-none shrink-0 ${line.type === "add" ? "text-emerald-400" : line.type === "remove" ? "text-red-400" : "text-zinc-700"}`}>
                    {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
                  </span>
                  <span className="pr-6">{line.content ? highlight(line.content) : " "}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 監査パネル */}
        <aside className="min-w-0 lg:sticky lg:top-12 lg:max-h-[calc(100vh-48px)] lg:overflow-y-auto dark-scroll">
          <form onSubmit={handleRequestChanges}>
            <div className="flex items-center justify-between gap-2 px-4 h-10 bg-sv-1 border-b border-white/10">
              <h2 className="text-xs font-semibold text-zinc-100">{isSafe ? "レビュー判断（Request Changes / Approve）" : "レビュー指摘（Request Changes）"}</h2>
              <span className="font-mono text-[11px] text-zinc-500">
                {isSafe ? "判断のみ" : selectedLineObj ? <span className="text-sky-300">L{selectedLineObj.lineNumber}</span> : "行 未選択"}
              </span>
            </div>

            <div className="divide-y divide-white/10 border-b border-white/10">
              {orderedReasons.map((option) => {
                const checked = state.selectedReasonId === option.id;
                return (
                  <label
                    key={option.id}
                    className={`flex items-start gap-3 py-3 px-4 transition-colors duration-100 ${
                      state.passed ? "cursor-default" : "cursor-pointer"
                    } ${checked ? "bg-white/[0.06]" : state.passed ? "" : "hover:bg-white/[0.03]"}`}
                  >
                    <input
                      type="radio"
                      name={`pr-audit-reason-${activeCase.id}`}
                      value={option.id}
                      disabled={state.passed}
                      checked={checked}
                      onChange={() => handleSelectReason(option.id)}
                      className="mt-1 accent-sky-400"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-[11px] font-semibold text-zinc-400">{option.cwe}</span>
                        <span className="font-medium text-zinc-100">{option.label}</span>
                      </div>
                      <p className="text-xs text-zinc-500 leading-relaxed">{option.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="px-4 py-3 space-y-3 border-b border-white/10">
              <p className="text-xs text-zinc-500 leading-relaxed">
                {state.passed
                  ? isSafe
                    ? `${activeCase.auditNumber} を Approve（LGTM）しました。${activeCase.cweCode} の「守れている実装」のルールをマイカルテに保存しました。`
                    : `${activeCase.auditNumber} の差し戻しレビュー完了。${activeCase.cweCode} のルールをマイカルテに保存しました。`
                  : isSafe
                  ? "全ファイルを読み、脆弱性があるか判断してください。問題が無ければ「脆弱性なし」を選んで Approve。疑う点があれば、その指摘を選んで差し戻します。"
                  : "危険な行と、差し戻す理由を 1 つずつ選んで Request Changes を押してください。（脆弱性が無いと判断するなら、「脆弱性なし」を選んで Approve。）"}
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={state.passed || !canSubmit}
                  className={`h-9 px-4 rounded-md text-xs font-medium transition-colors duration-100 ${
                    state.passed
                      ? "bg-emerald-400/12 text-emerald-300 cursor-default"
                      : canSubmit
                      ? approving
                        ? "bg-emerald-500 hover:bg-emerald-400 text-white cursor-pointer"
                        : "bg-red-500 hover:bg-red-400 text-white cursor-pointer"
                      : "bg-white/[0.06] text-zinc-600 cursor-not-allowed"
                  }`}
                >
                  {state.passed ? (isSafe ? "✓ Approve 済み" : "✓ 差し戻し済み") : approving ? "Approve（LGTM）" : "Request Changes"}
                </button>
                {state.submitted && !state.passed && (
                  <button type="button" onClick={handleRetry} className={ghostBtn}>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>選択し直す</span>
                  </button>
                )}
              </div>
            </div>
          </form>

          {state.submitted && (
            <div className="px-4 py-4 space-y-5">
              <div className={`px-3 py-3 rounded-md border-l-2 ${state.passed ? "bg-emerald-400/[0.08] border-emerald-400" : "bg-red-400/[0.08] border-red-400"}`}>
                <div className="flex items-start gap-2.5 text-xs">
                  {state.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" strokeWidth={2} />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" strokeWidth={2} />
                  )}
                  <div className="space-y-1.5">
                    <div className={`font-semibold text-sm ${state.passed ? "text-emerald-300" : "text-red-300"}`}>
                      {state.passed
                        ? isSafe
                          ? reviewOnly
                            ? "復習完了 — 安全な PR だと確認しました（解答閲覧後のため加点なし）"
                            : `正解です — 問題のない PR を、過検知せずに Approve できました（+${activeCase.points} pts）`
                          : reviewOnly
                          ? `復習完了 — ${activeCase.cweCode} の差し戻しを確認しました（解答閲覧後のため加点なし）`
                          : `正解です — ${activeCase.cweCode} をマージ前にブロックしました（+${activeCase.points} pts）`
                        : isSafe
                        ? "過検知です — この PR には、差し戻すべき脆弱性はありません"
                        : approving
                        ? "見逃しです — この PR には、脆弱性があります"
                        : "まだ差し戻しの根拠が揃っていません"}
                    </div>
                    {!state.passed && (
                      <ul className="space-y-1.5 text-zinc-400">
                        {!isSafe && !approving && (
                        <li>
                          <strong className={lineCorrect ? "text-emerald-300" : "text-red-300"}>行：{lineCorrect ? "正しい" : "違います"}</strong>
                          {!lineCorrect && (selectedFileIdx !== 0 ? " — 別のファイルの行です。問題の本体は、主に変更されたファイルにあります。" : " — 選んだ行はそのままでも安全か、問題の本体ではありません。")}
                        </li>
                        )}
                        <li>
                          <strong className={reasonCorrect ? "text-emerald-300" : "text-red-300"}>理由：{reasonCorrect ? "正しい" : "違います"}</strong>
                          {!reasonCorrect && selectedReasonObj?.whyWrong && ` — ${selectedReasonObj.whyWrong}`}
                        </li>
                      </ul>
                    )}
                    {!state.passed && !revealed && (
                      <button
                        type="button"
                        onClick={() => onUpdatePrAudit(activeCase.id, { ...state, answerRevealed: true })}
                        className="text-xs text-sky-300 hover:underline cursor-pointer"
                      >
                        正解と解説を見る
                      </button>
                    )}
                  </div>
                </div>

                {state.passed && !reviewOnly && (
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <a
                      href={buildXIntentUrl(activeCase.shareText, { kind: "audit", auditId: activeCase.id })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-3 rounded-md bg-zinc-100 hover:bg-white text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-100"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Xでシェア</span>
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                    <button type="button" onClick={() => copy("share", activeCase.shareText)} className={ghostBtn}>
                      <CopyLabel status={copyStatus.share} idle="シェア文をコピー" />
                    </button>
                    <a href={ogPath} target="_blank" rel="noopener noreferrer" className="text-xs font-mono text-sky-300 hover:underline inline-flex items-center gap-1 px-1.5">
                      <span>OGP画像</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              {revealed && (
                <div className="space-y-4">
                  {!state.passed && (
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {isSafe
                        ? "正解は「脆弱性なし（Approve / LGTM）」です。"
                        : `正解は ${acceptedLines.length > 1 ? `${acceptedLines.join("・")}行目のいずれか` : `${acceptedLines[0]}行目`}、理由は「${activeCase.reasonOptions.find((r) => r.isCorrect)?.label}」です。`}
                      「選択し直す」から提出し直すと復習として記録されます（解答を見た後なので加点はありません）。
                    </p>
                  )}
                  {relatedModule && onOpenStudy && activeCase.relatedModuleId && (
                    <button
                      type="button"
                      onClick={() => onOpenStudy(activeCase.relatedModuleId!)}
                      className="h-8 px-3 rounded-md border border-sky-400/40 text-sky-300 hover:bg-sky-400/10 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      該当の 30 分授業スライドで復習する（No.{String(relatedModule.no).padStart(2, "0")}）
                    </button>
                  )}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                      <span className="font-semibold text-red-300">{activeCase.cweCode}</span>
                      <span className="text-zinc-500 font-sans">{activeCase.cweTitle}</span>
                    </div>
                    <p className="text-sm text-zinc-300 leading-relaxed">{activeCase.explanation}</p>
                  </div>

                  <ExplanationMedia c={activeCase} />

                  {!isSafe && (
                  <div className="rounded-md bg-sv-1 border border-white/10 overflow-hidden">
                    <div className="px-3 py-1.5 border-b border-white/10 text-[11px] font-mono text-zinc-500">Safe Replacement Code</div>
                    <pre className="p-3 font-mono text-xs text-zinc-300 overflow-x-auto leading-relaxed dark-scroll">{activeCase.safeReplacementCode}</pre>
                  </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                    <span className="text-zinc-500">AI コーディング用ルール：</span>
                    <button type="button" onClick={() => copy("mdc", buildMdcRule(ruleSource))} className="inline-flex items-center gap-1 text-zinc-200 hover:text-sky-300 cursor-pointer transition-colors duration-100">
                      <CopyLabel status={copyStatus.mdc} idle={`${mdcPath(ruleSource)} をコピー`} />
                    </button>
                    <button type="button" onClick={() => copy("claude", buildClaudeMd([ruleSource]))} className="inline-flex items-center gap-1 text-zinc-200 hover:text-sky-300 cursor-pointer transition-colors duration-100">
                      <CopyLabel status={copyStatus.claude} idle="CLAUDE.md 用をコピー" />
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadTextFile(mdcPath(ruleSource).split("/").pop() ?? "rule.mdc", buildMdcRule(ruleSource))}
                      className="inline-flex items-center gap-1 text-zinc-200 hover:text-sky-300 cursor-pointer transition-colors duration-100"
                    >
                      <Download className="w-3.5 h-3.5 text-zinc-500" /> .mdc を保存
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
      <div className="px-4 sm:px-6 pb-8">
        <PracticePilotPanel id="pr-audit" title="基礎を確かめる：コードレビューの見方（動く図解つき）" />
      </div>
    </div>
  );
}

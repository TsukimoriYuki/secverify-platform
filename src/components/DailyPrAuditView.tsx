"use client";

import React, { useMemo, useState } from "react";
import {
  GitPullRequest,
  FileCode2,
  CheckCircle2,
  XCircle,
  MessageSquareWarning,
  Share2,
  RotateCcw,
  CalendarDays,
  ExternalLink,
  Download,
} from "lucide-react";
import { PR_AUDIT_CASES } from "@/data/prAuditData";
import { PrAuditCase, PrAuditReasonOption, PrAuditState } from "@/types/platform";
import { buildOgImagePath, buildXIntentUrl } from "@/lib/share";
import { CopyLabel, useCopyFeedback } from "@/components/learn/StageSharedPanels";
import { buildClaudeMd, buildMdcRule, downloadTextFile, mdcPath } from "@/lib/ruleFiles";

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

interface DailyPrAuditViewProps {
  /** シェアリンク（/?audit=041）からの着地時に最初に開く監査ID */
  initialAuditId?: string | null;
  prAudits: Record<string, PrAuditState>;
  onUpdatePrAudit: (auditId: string, next: PrAuditState) => void;
  onCompletePrAudit: (auditCase: PrAuditCase) => void;
}

const EMPTY_STATE: PrAuditState = {
  selectedLine: null,
  selectedReasonId: null,
  submitted: false,
  passed: false,
};

export function DailyPrAuditView({
  initialAuditId,
  prAudits,
  onUpdatePrAudit,
  onCompletePrAudit,
}: DailyPrAuditViewProps) {
  const [selectedAuditOverride, setSelectedAuditId] = useState<string | null>(null);
  const selectedAuditId = selectedAuditOverride ?? initialAuditId ?? PR_AUDIT_CASES[0].id;
  const { status: copyStatus, copy } = useCopyFeedback();

  const activeCase =
    PR_AUDIT_CASES.find((c) => c.id === selectedAuditId) ?? PR_AUDIT_CASES[0];
  const state = prAudits[activeCase.id] ?? EMPTY_STATE;

  const selectedLineObj = state.selectedLine
    ? activeCase.diffLines.find((l) => l.lineNumber === state.selectedLine)
    : null;
  const selectedReasonObj: PrAuditReasonOption | null | undefined = state.selectedReasonId
    ? activeCase.reasonOptions.find((r) => r.id === state.selectedReasonId)
    : null;
  const orderedReasons = useMemo(
    () => seededOrder(activeCase.reasonOptions, `pr-${activeCase.id}`),
    [activeCase]
  );
  const acceptedLines = activeCase.acceptedLines ?? [activeCase.vulnerableLineNumber];
  const lineCorrect = state.selectedLine !== null && acceptedLines.includes(state.selectedLine);
  const reasonCorrect = Boolean(selectedReasonObj?.isCorrect);
  const revealed = state.passed || Boolean(state.answerRevealed);
  const reviewOnly = state.passed && Boolean(state.answerRevealed);
  const ruleSource = ruleSourceFor(activeCase);

  const passedTotalCount = PR_AUDIT_CASES.filter((c) => prAudits[c.id]?.passed).length;

  const ogPath = buildOgImagePath({ kind: "audit", auditId: activeCase.id });

  const handleSelectLine = (lineNumber: number) => {
    if (state.passed) return;
    onUpdatePrAudit(activeCase.id, {
      ...state,
      selectedLine: lineNumber,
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
    if (!state.selectedLine || !state.selectedReasonId) return;

    const passed = lineCorrect && reasonCorrect;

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


  return (
    <div className="min-h-[calc(100vh-48px)] bg-[#FFFFFF]">
      {/* Archive Selector Strip (Clean flat tabs for #042 down to #038) */}
      <div className="bg-[#FFFFFF] border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-6 lg:px-8 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-1 h-11">
            {PR_AUDIT_CASES.map((item) => {
              const isSelected = item.id === activeCase.id;
              const isPassed = Boolean(prAudits[item.id]?.passed);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedAuditId(item.id)}
                  className={`relative h-full px-3 flex items-center gap-1.5 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? "text-[#0F172A] font-semibold"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  <span className="font-mono">#{item.id}</span>
                  <span className="text-[11px] font-mono text-[#64748B] hidden sm:inline">
                    {item.cweCode}
                  </span>
                  {isPassed && (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${prAudits[item.id]?.answerRevealed ? "text-[#94A3B8]" : "text-[#059669]"}`}
                      strokeWidth={2}
                      aria-label={prAudits[item.id]?.answerRevealed ? "復習済み（加点なし）" : "自力で正解"}
                    />
                  )}
                  {isSelected && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
                  )}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[11px] text-[#64748B] whitespace-nowrap shrink-0 tabular-nums">
            完了 {passedTotalCount}/{PR_AUDIT_CASES.length}
          </span>
        </div>
      </div>

      {/* Daily Audit Header Bar */}
      <div className="bg-[#F8FAFC] border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-6 lg:px-8 py-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#475569]">
            <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <CalendarDays className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={1.75} />
                <span>{activeCase.auditNumber}</span>
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#64748B]">
              {activeCase.dateLabel} · +{activeCase.points} pts
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-xl font-semibold text-[#0F172A] tracking-tight">
                {activeCase.prTitle}
              </h1>
              <span className="font-mono text-lg text-[#64748B] font-normal">
                {activeCase.prNumber}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569]">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-medium ${
                  state.passed
                    ? "bg-[#FEF2F2] text-[#DC2626]"
                    : "bg-[#ECFDF5] text-[#059669]"
                }`}
              >
                <GitPullRequest className="w-3.5 h-3.5" strokeWidth={2} />
                <span>{state.passed ? "Changes requested" : "Open"}</span>
              </span>
              <span>
                <strong className="font-mono text-[#0F172A]">{activeCase.author}</strong>{" "}
                wants to merge 1 commit into{" "}
                <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A]">
                  {activeCase.targetBranch}
                </code>{" "}
                from{" "}
                <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A]">
                  {activeCase.sourceBranch}
                </code>
              </span>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed max-w-3xl pt-1">
              {activeCase.description}
            </p>
          </div>
        </div>
      </div>

      {/* Main Files Changed Diff & Review Workspace */}
      <div className="max-w-5xl mx-auto px-6 lg:px-8 py-8 space-y-8">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2 text-xs">
              <FileCode2 className="w-4 h-4 text-[#64748B]" strokeWidth={1.75} />
              <span className="font-mono font-medium text-[#0F172A]">
                {activeCase.filePath}
              </span>
              <span className="font-mono text-[11px] text-[#059669]">
                +{activeCase.additions}
              </span>
              <span className="font-mono text-[11px] text-[#DC2626]">
                -{activeCase.deletions}
              </span>
            </div>
            <span className="text-xs text-[#64748B]">
              マージ前に差し戻すべき危険な1行をクリックして選択
            </span>
          </div>

          {/* Dark Slate #0F172A Interactive Diff */}
          <div className="rounded-md bg-[#0F172A] overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>{activeCase.hunkHeader}</span>
              <span>
                {state.selectedLine ? `選択中: ${state.selectedLine}行目` : "行をクリックして選択"}
              </span>
            </div>

            <div className="overflow-x-auto py-1.5 font-mono text-xs code-scroll">
              {activeCase.diffLines.map((line) => {
                const isSelected = state.selectedLine === line.lineNumber;
                const showCorrectHighlight = revealed && acceptedLines.includes(line.lineNumber);

                let rowBg =
                  line.type === "add"
                    ? "bg-emerald-500/[0.08] hover:bg-slate-800/80 text-slate-100"
                    : "hover:bg-slate-800/60 text-slate-400";

                if (isSelected) rowBg = "bg-[#2563EB]/25 text-white";
                if (showCorrectHighlight) rowBg = "bg-rose-500/20 text-rose-100";

                return (
                  <button
                    key={line.lineNumber}
                    type="button"
                    onClick={() => handleSelectLine(line.lineNumber)}
                    className={`w-full text-left flex items-center px-3 leading-6 whitespace-pre transition-colors ${
                      state.passed ? "cursor-default" : "cursor-pointer"
                    } ${rowBg}`}
                  >
                    <span className="w-5 shrink-0 select-none text-center">
                      {isSelected ? (
                        <span className="inline-block w-1.5 h-3.5 rounded-sm bg-[#2563EB]" />
                      ) : showCorrectHighlight ? (
                        <span className="inline-block w-1.5 h-3.5 rounded-sm bg-[#DC2626]" />
                      ) : null}
                    </span>
                    <span className="w-7 text-right pr-2 text-slate-500 select-none tabular-nums shrink-0">
                      {line.oldLineNumber ?? ""}
                    </span>
                    <span className="w-7 text-right pr-3 text-slate-500 select-none tabular-nums shrink-0">
                      {line.lineNumber}
                    </span>
                    <span
                      className={`w-4 select-none shrink-0 font-semibold ${
                        line.type === "add" ? "text-emerald-400" : "text-slate-600"
                      }`}
                    >
                      {line.type === "add" ? "+" : " "}
                    </span>
                    <span className="flex-1">{line.content || " "}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Review Decision Form */}
        <form onSubmit={handleRequestChanges} className="space-y-6 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <MessageSquareWarning
                className="w-4 h-4 text-[#0F172A]"
                strokeWidth={1.75}
              />
              <h2 className="text-sm font-semibold text-[#0F172A]">
                レビュー指摘事項（Request Changes）
              </h2>
            </div>

            {selectedLineObj ? (
              <span className="font-mono text-xs text-[#2563EB] font-medium">
                選択中: {selectedLineObj.lineNumber}行目
              </span>
            ) : (
              <span className="text-xs text-[#64748B]">
                まだ行が選択されていません（上のDiffをクリック）
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-200 border-b border-slate-200">
            {orderedReasons.map((option) => {
              const checked = state.selectedReasonId === option.id;
              return (
                <label
                  key={option.id}
                  className={`flex items-start gap-3 py-3.5 px-2 transition-colors ${
                    state.passed ? "cursor-default" : "cursor-pointer"
                  } ${checked ? "bg-[#F8FAFC]" : "hover:bg-[#F8FAFC]"}`}
                >
                  <input
                    type="radio"
                    name={`pr-audit-reason-${activeCase.id}`}
                    value={option.id}
                    disabled={state.passed}
                    checked={checked}
                    onChange={() => handleSelectReason(option.id)}
                    className="mt-1 accent-[#2563EB]"
                  />
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-[11px] font-semibold text-[#475569]">
                        {option.cwe}
                      </span>
                      <span className="font-medium text-[#0F172A]">{option.label}</span>
                    </div>
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      {option.description}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs text-[#64748B]">
              {state.passed
                ? `${activeCase.auditNumber} の差し戻しレビュー完了。${activeCase.cweCode} のルールをマイカルテに保存しました。`
                : "危険な行と、差し戻す理由を1つずつ選んで Request Changes を押してください。"}
            </span>

            <div className="flex items-center gap-2.5">
              {state.submitted && !state.passed && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="h-9 px-3.5 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>選択し直す</span>
                </button>
              )}

              <button
                type="submit"
                disabled={
                  state.passed || !state.selectedLine || !state.selectedReasonId
                }
                className={`h-9 px-4 rounded-md text-xs font-medium transition-colors ${
                  state.passed
                    ? "bg-[#ECFDF5] text-[#059669] cursor-default"
                    : state.selectedLine && state.selectedReasonId
                    ? "bg-[#DC2626] hover:bg-[#B91C1C] text-white cursor-pointer"
                    : "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed"
                }`}
              >
                {state.passed ? "✓ 差し戻し済み" : "Request Changes"}
              </button>
            </div>
          </div>
        </form>

        {/* Post-Submission Result, CWE Explanation & X Share (share only after a correct review) */}
        {state.submitted && (
          <section className="pt-8 border-t border-slate-200 space-y-6">
            <div
              className={`px-4 py-3.5 rounded-md flex flex-wrap items-start justify-between gap-4 ${
                state.passed
                  ? "bg-[#ECFDF5] border-l-2 border-[#059669]"
                  : "bg-[#FEF2F2] border-l-2 border-[#DC2626]"
              }`}
            >
              <div className="flex items-start gap-2.5 text-xs">
                {state.passed ? (
                  <CheckCircle2
                    className="w-4 h-4 text-[#059669] shrink-0 mt-0.5"
                    strokeWidth={2}
                  />
                ) : (
                  <XCircle
                    className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5"
                    strokeWidth={2}
                  />
                )}
                <div className="space-y-1">
                  <div
                    className={`font-semibold text-sm ${
                      state.passed ? "text-[#059669]" : "text-[#DC2626]"
                    }`}
                  >
                    {state.passed
                      ? reviewOnly
                        ? `復習完了 — ${activeCase.cweCode} の差し戻しを確認しました（解答閲覧後のため加点なし）`
                        : `正解です — ${activeCase.cweCode} をマージ前にブロックしました（+${activeCase.points} pts）`
                      : "まだ差し戻しの根拠が揃っていません"}
                  </div>
                  {!state.passed && (
                    <ul className="space-y-1.5 text-[#475569]">
                      <li>
                        <strong className={lineCorrect ? "text-[#059669]" : "text-[#DC2626]"}>
                          行：{lineCorrect ? "正しい" : "違います"}
                        </strong>
                        {!lineCorrect && " — 選んだ行はそのままでも安全か、問題の本体ではありません。"}
                      </li>
                      <li>
                        <strong className={reasonCorrect ? "text-[#059669]" : "text-[#DC2626]"}>
                          理由：{reasonCorrect ? "正しい" : "違います"}
                        </strong>
                        {!reasonCorrect && selectedReasonObj?.whyWrong && ` — ${selectedReasonObj.whyWrong}`}
                      </li>
                    </ul>
                  )}
                  {!state.passed && !revealed && (
                    <button
                      type="button"
                      onClick={() => onUpdatePrAudit(activeCase.id, { ...state, answerRevealed: true })}
                      className="text-xs text-[#2563EB] hover:underline cursor-pointer"
                    >
                      正解と解説を見る
                    </button>
                  )}
                </div>
              </div>

              {state.passed && !reviewOnly && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={buildXIntentUrl(activeCase.shareText, {
                    kind: "audit",
                    auditId: activeCase.id,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-md bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Xでシェア</span>
                  <ExternalLink className="w-3 h-3 opacity-75" />
                </a>

                <button
                  type="button"
                  onClick={() => copy("share", activeCase.shareText)}
                  className="h-8 px-3 rounded-md bg-[#FFFFFF] hover:bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CopyLabel status={copyStatus.share} idle="シェア文をコピー" />
                </button>

                <a
                  href={ogPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-[#2563EB] hover:underline inline-flex items-center gap-1 px-1.5"
                >
                  <span>OGP画像</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              )}
            </div>

            {/* CWE Technical Explanation & Safe Code（正解後、または「正解と解説を見る」後のみ） */}
            {revealed && (
            <div className="pt-5 border-t border-slate-200 space-y-4">
              {!state.passed && (
                <p className="text-xs text-[#475569]">
                  正解は {acceptedLines.length > 1 ? `${acceptedLines.join("・")}行目のいずれか` : `${acceptedLines[0]}行目`}、理由は「
                  {activeCase.reasonOptions.find((r) => r.isCorrect)?.label}」です。「選択し直す」から提出し直すと復習として記録されます（解答を見た後なので加点はありません）。
                </p>
              )}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="font-semibold text-[#DC2626]">
                    {activeCase.cweCode}
                  </span>
                  <span className="text-[#64748B]">{activeCase.cweTitle}</span>
                </div>
                <p className="text-sm text-[#475569] leading-relaxed">
                  {activeCase.explanation}
                </p>
              </div>

              <div className="rounded-md bg-[#0F172A] text-slate-200 overflow-hidden">
                <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>安全な実装例</span>
                </div>
                <pre className="p-4 font-mono text-xs text-emerald-200 overflow-x-auto leading-relaxed code-scroll">
                  {activeCase.safeReplacementCode}
                </pre>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <span className="text-[#64748B]">AI コーディング用ルール：</span>
                <button
                  type="button"
                  onClick={() => copy("mdc", buildMdcRule(ruleSource))}
                  className="inline-flex items-center gap-1 text-[#0F172A] hover:text-[#2563EB] cursor-pointer"
                >
                  <CopyLabel status={copyStatus.mdc} idle={`${mdcPath(ruleSource)} をコピー`} />
                </button>
                <button
                  type="button"
                  onClick={() => copy("claude", buildClaudeMd([ruleSource]))}
                  className="inline-flex items-center gap-1 text-[#0F172A] hover:text-[#2563EB] cursor-pointer"
                >
                  <CopyLabel status={copyStatus.claude} idle="CLAUDE.md 用をコピー" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(mdcPath(ruleSource).split("/").pop() ?? "rule.mdc", buildMdcRule(ruleSource))
                  }
                  className="inline-flex items-center gap-1 text-[#0F172A] hover:text-[#2563EB] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#475569]" /> .mdc を保存
                </button>
              </div>
            </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

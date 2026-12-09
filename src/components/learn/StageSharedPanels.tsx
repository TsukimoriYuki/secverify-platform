"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  ArrowRight,
  Copy,
  Check,
  Share2,
  ExternalLink,
  FileCode2,
  Clock,
  BookOpen,
} from "lucide-react";
import {
  CurriculumStageMeta,
  PatchOption,
  PlayableStageId,
  StageDigestCarte,
} from "@/types/platform";
import { buildOgImagePath, buildXIntentUrl } from "@/lib/share";

interface StagePatchStepProps {
  filePathHint: string;
  points: number;
  patchOptions: PatchOption[];
  isPatched: boolean;
  onApplyCorrectPatch: () => void;
  onGoToTakeaway: () => void;
  postPatchHint: string;
}

export function StagePatchStep({
  filePathHint,
  points,
  patchOptions,
  isPatched,
  onApplyCorrectPatch,
  onGoToTakeaway,
  postPatchHint,
}: StagePatchStepProps) {
  const correctOptionId = patchOptions.find((p) => p.isCorrect)?.id ?? "B";
  const [selectedPatch, setSelectedPatch] = useState<"A" | "B" | "C" | null>(
    isPatched ? correctOptionId : null
  );
  const [submittedPatch, setSubmittedPatch] = useState<"A" | "B" | "C" | null>(
    isPatched ? correctOptionId : null
  );

  const effectiveSelected = isPatched ? correctOptionId : selectedPatch;
  const effectiveSubmitted = isPatched ? correctOptionId : submittedPatch;
  const submittedObj = effectiveSubmitted
    ? patchOptions.find((p) => p.id === effectiveSubmitted)
    : null;

  const handleSubmit = () => {
    if (!effectiveSelected || isPatched) return;
    setSubmittedPatch(effectiveSelected);
    const chosen = patchOptions.find((p) => p.id === effectiveSelected);
    if (chosen?.isCorrect) {
      onApplyCorrectPatch();
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            サーバーサイド修正パッチを選択（3択）
          </h2>
          <span className="font-mono text-xs text-[#64748B]">
            {filePathHint} · +{points} pts
          </span>
        </div>
        <p className="text-xs text-[#475569]">
          この脆弱性を根本から塞げるサーバーサイド修正差分（Git Diff）を1つ選んで適用してください。
        </p>
      </div>

      <div className="divide-y divide-slate-200 border-y border-slate-200">
        {patchOptions.map((option) => {
          const checked = effectiveSelected === option.id;
          return (
            <div
              key={option.id}
              onClick={() => {
                if (!isPatched) setSelectedPatch(option.id);
              }}
              className={`py-5 space-y-3 transition-colors -mx-3 px-3 ${
                isPatched ? "cursor-default" : "cursor-pointer"
              } ${checked ? "bg-[#F8FAFC] rounded" : "hover:bg-[#F8FAFC]/60"}`}
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="radio"
                  name={`patch-${filePathHint}`}
                  checked={checked}
                  disabled={isPatched}
                  onChange={() => setSelectedPatch(option.id)}
                  className="mt-1 accent-[#2563EB]"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    {option.title}
                  </div>
                  <div className="text-xs text-[#64748B]">{option.summary}</div>
                </div>
              </label>

              <div className="rounded-md bg-[#0F172A] py-2 font-mono text-[11px] overflow-x-auto code-scroll">
                {option.diffLines.map((line, idx) => {
                  const rowClass =
                    line.type === "add"
                      ? "bg-emerald-500/15 text-emerald-200"
                      : line.type === "remove"
                      ? "bg-rose-500/15 text-rose-200"
                      : "text-slate-400";
                  const marker =
                    line.type === "add" ? "+" : line.type === "remove" ? "-" : " ";
                  return (
                    <div
                      key={idx}
                      className={`flex px-3 leading-5 whitespace-pre ${rowClass}`}
                    >
                      <span className="w-6 text-right pr-2 text-slate-500 select-none tabular-nums shrink-0">
                        {line.lineNoOld ?? ""}
                      </span>
                      <span className="w-6 text-right pr-2 text-slate-500 select-none tabular-nums shrink-0">
                        {line.lineNoNew ?? ""}
                      </span>
                      <span className="w-4 select-none shrink-0 font-semibold">
                        {marker}
                      </span>
                      <span>{line.content}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {submittedObj && (
        <div
          className={`px-4 py-3.5 rounded-md text-xs flex items-start gap-2.5 ${
            submittedObj.isCorrect
              ? "bg-[#ECFDF5] text-[#0F172A] border-l-2 border-[#059669]"
              : "bg-[#FEF2F2] text-[#0F172A] border-l-2 border-[#DC2626]"
          }`}
        >
          {submittedObj.isCorrect ? (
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
          <div className="space-y-1.5">
            <div
              className={`font-semibold ${
                submittedObj.isCorrect ? "text-[#059669]" : "text-[#DC2626]"
              }`}
            >
              {submittedObj.isCorrect
                ? `パッチ検証合格 — ステージ完了 (+${points} pts)`
                : "パッチ不採用 — 脆弱性が残存しています"}
            </div>
            <p className="text-[#475569] leading-relaxed">
              {submittedObj.reviewFeedback}
            </p>
            {submittedObj.isCorrect && (
              <button
                type="button"
                onClick={onGoToTakeaway}
                className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:underline pt-1 cursor-pointer"
              >
                <span>Step 4: CWEカルテと .cursorrules を取得する</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <span className="text-xs text-[#64748B]">
          {isPatched
            ? postPatchHint
            : "適切な修正差分を選択してパッチ検証を実行してください。"}
        </span>
        <button
          type="button"
          disabled={!effectiveSelected || isPatched}
          onClick={handleSubmit}
          className={`h-9 px-4 rounded-md text-xs font-medium transition-colors ${
            isPatched
              ? "bg-[#ECFDF5] text-[#059669] cursor-default"
              : effectiveSelected
              ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
              : "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed"
          }`}
        >
          {isPatched ? "✓ 修正適用・検証済" : "パッチを適用して検証"}
        </button>
      </div>
    </div>
  );
}

interface StageTakeawayStepProps {
  digest: StageDigestCarte;
  isPatched: boolean;
  onGoToPatch: () => void;
  nextStageId?: PlayableStageId;
  nextStageLabel?: string;
  onSelectNextStage?: (stageId: PlayableStageId) => void;
}

export function StageTakeawayStep({
  digest,
  isPatched,
  onGoToPatch,
  nextStageId,
  nextStageLabel,
  onSelectNextStage,
}: StageTakeawayStepProps) {
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedRule, setCopiedRule] = useState(false);

  const ogPath = buildOgImagePath({ kind: "stage", stageId: digest.stageId });

  const handleCopy = async (text: string, kind: "share" | "rule") => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
    if (kind === "share") {
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2500);
    } else {
      setCopiedRule(true);
      window.setTimeout(() => setCopiedRule(false), 2500);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-8">
      {!isPatched && (
        <div className="bg-[#F8FAFC] border-l-2 border-[#2563EB] px-4 py-3 text-xs text-[#475569] flex items-center justify-between gap-3">
          <span>
            Step 3 の防御コード修正を完了すると、このCWEカルテと `.cursorrules` がポートフォリオに自動保存されます。
          </span>
          <button
            type="button"
            onClick={onGoToPatch}
            className="text-[#2563EB] font-medium hover:underline shrink-0 cursor-pointer"
          >
            Step 3へ戻る
          </button>
        </div>
      )}

      {/* 4-1: CWE Digest Carte */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#2563EB]">
                {digest.cweCode}
              </span>
              <span
                className={`text-[11px] font-mono font-medium px-2 py-0.5 rounded ${
                  isPatched
                    ? "bg-[#ECFDF5] text-[#059669]"
                    : "bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {isPatched ? "STATUS: FIXED & VERIFIED" : "STATUS: PREVIEW"}
              </span>
            </div>
            <h2 className="text-base font-semibold text-[#0F172A] mt-1">
              CWEダイジェスト・カルテ
            </h2>
          </div>

          {isPatched && (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildXIntentUrl(digest.shareText, {
                kind: "stage",
                stageId: digest.stageId,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 rounded-md bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Xでシェア</span>
              <ExternalLink className="w-3 h-3 opacity-75" />
            </a>

            <button
              type="button"
              onClick={() => handleCopy(digest.shareText, "share")}
              className="h-8 px-3 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedShare ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#059669]" />
                  <span className="text-[#059669]">コピー済</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#475569]" />
                  <span>シェア文をコピー</span>
                </>
              )}
            </button>

            <a
              href={ogPath}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-2.5 rounded-md text-xs text-[#2563EB] hover:underline inline-flex items-center gap-1 font-mono"
            >
              <span>OGP画像</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          )}
        </div>

        <dl className="divide-y divide-slate-200 border-y border-slate-200 text-xs">
          <div className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <dt className="sm:col-span-3 font-medium text-[#64748B]">脆弱性名称</dt>
            <dd className="sm:col-span-9 text-[#0F172A] font-medium">
              {digest.cweName}
              <div className="font-mono text-[11px] text-[#64748B] font-normal mt-0.5">
                {digest.owaspRef}
              </div>
            </dd>
          </div>
          <div className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <dt className="sm:col-span-3 font-medium text-[#64748B]">発生メカニズム</dt>
            <dd className="sm:col-span-9 text-[#475569] leading-relaxed">
              {digest.summary}
            </dd>
          </div>
          <div className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <dt className="sm:col-span-3 font-medium text-[#64748B]">ビジネス影響</dt>
            <dd className="sm:col-span-9 text-[#475569] leading-relaxed">
              {digest.impactScope}
            </dd>
          </div>
          <div className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <dt className="sm:col-span-3 font-medium text-[#64748B]">検証済み防御策</dt>
            <dd className="sm:col-span-9 text-[#0F172A] leading-relaxed">
              {digest.remediationRule}
            </dd>
          </div>
          <div className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <dt className="sm:col-span-3 font-medium text-[#64748B]">演習証跡シード</dt>
            <dd className="sm:col-span-9 font-mono text-[11px] text-[#059669]">
              {digest.labId} · {digest.uniqueSeed}
            </dd>
          </div>
        </dl>
      </section>

      {/* 4-2: .cursorrules / CLAUDE.md Rule */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-[#2563EB]" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                .cursorrules / CLAUDE.md 防御ルール
              </h3>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              リポジトリ直下へ配置して、AIコーディングツールによる同種脆弱性の再発を予防します。
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleCopy(digest.cursorRuleMarkdown, "rule")}
            className="h-8 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedRule ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>コピーしました</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>1クリックコピー</span>
              </>
            )}
          </button>
        </div>

        <div className="rounded-md bg-[#0F172A] text-slate-200 overflow-hidden">
          <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>.cursorrules / CLAUDE.md (Markdown)</span>
            {isPatched && (
              <span className="text-emerald-400">✓ ポートフォリオに自動保存済</span>
            )}
          </div>
          <pre className="p-4 font-mono text-xs text-slate-200 whitespace-pre-wrap leading-relaxed code-scroll">
            {digest.cursorRuleMarkdown}
          </pre>
        </div>
      </section>

      {/* Next Stage Navigation */}
      {nextStageId && nextStageLabel && onSelectNextStage && (
        <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
          <span className="text-xs text-[#64748B]">次の推奨カリキュラム</span>
          <button
            type="button"
            onClick={() => onSelectNextStage(nextStageId)}
            className="h-9 px-4 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>{nextStageLabel} へ進む</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

interface ComingSoonStageViewProps {
  stage: CurriculumStageMeta;
  onSelectPlayable: (stageId: PlayableStageId) => void;
  onOpenChallenge: () => void;
}

export function ComingSoonStageView({
  stage,
  onSelectPlayable,
  onOpenChallenge,
}: ComingSoonStageViewProps) {
  return (
    <div className="flex-1 overflow-y-auto bg-[#FFFFFF] px-6 lg:px-10 py-10">
      <div className="max-w-3xl space-y-8">
        <div className="space-y-2 pb-6 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
            <span className="text-[#64748B]">STAGE {stage.id}</span>
            <span className="text-slate-300">/</span>
            <span className="text-[#2563EB] font-semibold">{stage.cweCode}</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
              <Clock className="w-3 h-3" />
              <span>Coming Soon</span>
            </span>
          </div>
          <h2 className="text-xl font-semibold text-[#0F172A]">{stage.title}</h2>
          <p className="text-sm text-[#475569] leading-relaxed">{stage.summary}</p>
        </div>

        <dl className="divide-y divide-slate-200 border-b border-slate-200 text-xs">
          <div className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <dt className="sm:col-span-3 font-medium text-[#64748B]">ステージ区分</dt>
            <dd className="sm:col-span-9 text-[#0F172A]">{stage.stageGroupLabel}</dd>
          </div>
          <div className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <dt className="sm:col-span-3 font-medium text-[#64748B]">到達スキル</dt>
            <dd className="sm:col-span-9 text-[#0F172A] leading-relaxed">
              {stage.targetOutcome}
            </dd>
          </div>
          <div className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <dt className="sm:col-span-3 font-medium text-[#64748B]">公開ステータス</dt>
            <dd className="sm:col-span-9 text-[#475569]">
              インタラクティブ演習コンテナを構築中です。現在は中核4ステージ（0-1 / 1-2 / 2-1 / 3-1）および実戦インシデント調査（INC-2026-089）を今すぐ体験できます。
            </dd>
          </div>
        </dl>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
            <BookOpen className="w-4 h-4 text-[#2563EB]" />
            <span>今すぐ操作できる公開中ステージ</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {(
              [
                { id: "0-1", label: "Stage 0-1: 価格改ざん (CWE-472)" },
                { id: "1-2", label: "Stage 1-2: 公開秘密鍵 (CWE-798)" },
                { id: "2-1", label: "Stage 2-1: IDOR請求書 (CWE-639)" },
                { id: "3-1", label: "Stage 3-1: SQLインジェクション (CWE-89)" },
              ] as { id: PlayableStageId; label: string }[]
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onSelectPlayable(btn.id)}
                className="h-8 px-3 rounded-md bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-slate-200 hover:border-[#2563EB]/40 text-xs font-medium text-[#0F172A] hover:text-[#2563EB] transition-colors cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
            {stage.stageGroup === 4 && (
              <button
                type="button"
                onClick={onOpenChallenge}
                className="h-8 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>実戦インシデント調査 (INC-2026-089) を開く</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

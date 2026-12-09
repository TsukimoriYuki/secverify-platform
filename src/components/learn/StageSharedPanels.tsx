"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  ArrowRight,
  ArrowLeft,
  Copy,
  Check,
  Share2,
  ExternalLink,
  Download,
  LifeBuoy,
  Lock,
  ChevronDown,
} from "lucide-react";
import {
  FoundationId,
  CurriculumStageMeta,
  DiffLine,
  PatchOption,
  PlayableStageId,
  StageDigestCarte,
  StageLabGuide,
  StageProgress,
} from "@/types/platform";
import { buildXIntentUrl } from "@/lib/share";
import { getFoundation } from "@/data/foundationData";
import { copyText, type CopyStatus } from "@/lib/clipboard";
import { buildClaudeMd, buildMdcRule, downloadTextFile, mdcPath } from "@/lib/ruleFiles";

/* ------------------------------------------------------------------ */
/* 共通の小部品                                                          */
/* ------------------------------------------------------------------ */

export function useCopyFeedback() {
  const [status, setStatus] = useState<Record<string, CopyStatus>>({});
  const copy = async (key: string, text: string) => {
    const ok = await copyText(text);
    setStatus((s) => ({ ...s, [key]: ok ? "copied" : "failed" }));
    window.setTimeout(() => setStatus((s) => ({ ...s, [key]: "idle" })), 2500);
  };
  return { status, copy };
}

export function CopyLabel({ status, idle }: { status: CopyStatus | undefined; idle: string }) {
  if (status === "copied")
    return (
      <>
        <Check className="w-3.5 h-3.5 text-[#059669]" />
        <span className="text-[#059669]">コピーしました</span>
      </>
    );
  if (status === "failed")
    return (
      <>
        <XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
        <span className="text-[#DC2626]">コピーできませんでした</span>
      </>
    );
  return (
    <>
      <Copy className="w-3.5 h-3.5 text-[#475569]" />
      <span>{idle}</span>
    </>
  );
}

function DiffBlock({ lines }: { lines: DiffLine[] }) {
  return (
    <div className="rounded-md bg-[#0F172A] py-2 font-mono text-[11px] overflow-x-auto code-scroll">
      {lines.map((line, idx) => {
        const rowClass =
          line.type === "add"
            ? "bg-emerald-500/15 text-emerald-200"
            : line.type === "remove"
            ? "bg-rose-500/15 text-rose-200"
            : "text-slate-400";
        const marker = line.type === "add" ? "+" : line.type === "remove" ? "-" : " ";
        return (
          <div key={idx} className={`flex px-3 leading-5 whitespace-pre ${rowClass}`}>
            <span className="w-6 text-right pr-2 text-slate-500 select-none tabular-nums shrink-0">
              {line.lineNoOld ?? ""}
            </span>
            <span className="w-6 text-right pr-2 text-slate-500 select-none tabular-nums shrink-0">
              {line.lineNoNew ?? ""}
            </span>
            <span className="w-4 select-none shrink-0 font-semibold">{marker}</span>
            <span>{line.content}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* StageLabFrame: ① 再現する → ② 修正を選ぶ → ③ 解説と対策               */
/* ------------------------------------------------------------------ */

type Phase = "attack" | "patch" | "review";

export interface StageExplanation {
  title: string;
  body: string;
  notes: { label: string; text: string }[];
}

/** 各演習の前提になる Phase 0 モジュール */
const STAGE_REVIEW_FOUNDATION: Record<PlayableStageId, FoundationId> = {
  "0-1": "f01",
  "1-2": "f03",
  "2-1": "f04",
  "3-1": "f03",
};

export interface StageLabProps {
  progress: StageProgress;
  onMarkExploited: () => void;
  onCompleteRemediation: () => void;
  onRecordHint: (level: number) => void;
  onRecordAttempt: (correct: boolean) => void;
  onSelectStage: (id: PlayableStageId) => void;
  onOpenPrAudit: () => void;
  onOpenChallenge: () => void;
  onOpenFoundation: (id: FoundationId) => void;
}

export interface StageNextAction {
  label: string;
  onClick: () => void;
}

interface StageLabFrameProps {
  stageId: PlayableStageId;
  guide: StageLabGuide;
  progress: StageProgress;
  /** 標的アプリと必要最小限の操作パネル */
  app: React.ReactNode;
  /** ヒント3の入力例を、その場でアプリにセットする */
  exampleAction?: { label: string; run: () => void };
  patch: {
    filePathHint: string;
    points: number;
    options: PatchOption[];
    /** 正解パッチ適用時（進捗保存＋修正後の挙動で再実行） */
    onApplyCorrect: () => void;
    /** 修正後に左のアプリで確かめられること */
    postPatchHint: string;
  };
  explanation: StageExplanation;
  digest: StageDigestCarte;
  onRecordHint: (level: number) => void;
  onRecordAttempt: (correct: boolean) => void;
  onOpenFoundation: (id: FoundationId) => void;
  nextActions: StageNextAction[];
}

export function StageLabFrame(props: StageLabFrameProps) {
  const { progress } = props;
  const [phase, setPhase] = useState<Phase>(
    progress.patched ? "review" : progress.exploited ? "patch" : "attack"
  );

  const steps: { id: Phase; label: string; enabled: boolean; done: boolean }[] = [
    { id: "attack", label: "再現する", enabled: true, done: progress.exploited },
    { id: "patch", label: "修正を選ぶ", enabled: progress.exploited, done: progress.patched },
    { id: "review", label: "解説と対策", enabled: progress.patched, done: false },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Stepper */}
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" aria-label="演習の進行">
        {steps.map((st, i) => {
          const active = phase === st.id;
          return (
            <li key={st.id} className="flex items-center gap-2">
              {i > 0 && <span className="text-slate-300">—</span>}
              <button
                type="button"
                disabled={!st.enabled}
                onClick={() => setPhase(st.id)}
                aria-current={active ? "step" : undefined}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded transition-colors ${
                  active
                    ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
                    : st.enabled
                    ? "text-[#475569] hover:text-[#0F172A] cursor-pointer"
                    : "text-[#94A3B8] cursor-not-allowed"
                }`}
              >
                {st.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                ) : (
                  <span
                    className={`w-4 h-4 rounded-full border text-[10px] leading-none flex items-center justify-center ${
                      active ? "border-[#2563EB]" : "border-current"
                    }`}
                  >
                    {i + 1}
                  </span>
                )}
                {st.label}
              </button>
            </li>
          );
        })}
      </ol>

      {phase === "attack" && <AttackPhase {...props} onNext={() => setPhase("patch")} />}
      {phase === "patch" && (
        <PatchPhase
          {...props}
          onBack={() => setPhase("attack")}
          onReview={() => setPhase("review")}
        />
      )}
      {phase === "review" && <ReviewPhase {...props} />}
    </div>
  );
}

/* ---------------------------- ① 再現 ---------------------------- */

function AttackPhase({
  guide,
  progress,
  app,
  exampleAction,
  onRecordHint,
  onOpenFoundation,
  stageId,
  onNext,
}: StageLabFrameProps & { onNext: () => void }) {
  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <div className="space-y-1">
          {guide.brief.slice(0, 3).map((line, i) => (
            <p
              key={i}
              className={i === 0 ? "text-sm font-medium text-[#0F172A]" : "text-sm text-[#475569]"}
            >
              {line}
            </p>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <HintPanelToggle
            guide={guide}
            initialRevealed={progress.hintsUsed ?? 0}
            onRecordHint={onRecordHint}
            exampleAction={exampleAction}
            reviewLink={{
              label: `前提知識：${String(getFoundation(STAGE_REVIEW_FOUNDATION[stageId]).no).padStart(2, "0")}. ${getFoundation(STAGE_REVIEW_FOUNDATION[stageId]).title}を復習する`,
              run: () => onOpenFoundation(STAGE_REVIEW_FOUNDATION[stageId]),
            }}
          />
          <NextButton
            enabled={progress.exploited}
            onClick={onNext}
            label="次へ：修正パッチを選ぶ"
            disabledNote="まず下のアプリで脆弱性を再現してください"
          />
        </div>
      </section>

      {progress.exploited && (
        <div className="px-4 py-3 rounded-md bg-[#ECFDF5] text-xs text-[#065F46] flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            脆弱性を再現できました。次は、この穴をサーバー側で塞ぐ修正を選びます。
          </span>
          <button
            type="button"
            onClick={onNext}
            className="font-semibold text-[#047857] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            修正パッチを選ぶ <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <section className="border border-slate-200 rounded-lg overflow-hidden">{app}</section>
    </div>
  );
}

function NextButton({
  enabled,
  onClick,
  label,
  disabledNote,
}: {
  enabled: boolean;
  onClick: () => void;
  label: string;
  disabledNote: string;
}) {
  return (
    <div className="flex items-center gap-3">
      {!enabled && <span className="text-xs text-[#64748B]">{disabledNote}</span>}
      <button
        type="button"
        disabled={!enabled}
        onClick={onClick}
        className={`h-9 px-4 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
          enabled
            ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
            : "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed"
        }`}
      >
        {label}
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function HintPanelToggle({
  guide,
  initialRevealed,
  onRecordHint,
  exampleAction,
  reviewLink,
}: {
  guide: StageLabGuide;
  initialRevealed: number;
  onRecordHint: (level: number) => void;
  exampleAction?: { label: string; run: () => void };
  reviewLink: { label: string; run: () => void };
}) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState(initialRevealed);

  const reveal = () => {
    const next = Math.min(3, revealed + 1);
    setRevealed(next);
    onRecordHint(next);
  };

  return (
    <div className="w-full sm:w-auto sm:flex-1 space-y-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="h-9 px-3 rounded-md border border-slate-200 bg-[#FFFFFF] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
      >
        <LifeBuoy className="w-3.5 h-3.5 text-[#2563EB]" />
        ヘルプ（ヒント）
        <span className="text-[#64748B] font-normal tabular-nums">{revealed}/3</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="max-w-2xl rounded-md bg-[#F8FAFC] px-4 py-3 space-y-3 text-xs">
          {revealed === 0 && (
            <p className="text-[#475569]">
              詰まったら、ヒントを1段階ずつ開けます。まずは自分で考えてみて、それでも分からないときに使いましょう。
            </p>
          )}
          {guide.hints.slice(0, revealed).map((h, i) => (
            <div key={i} className="space-y-1">
              <div className="font-semibold text-[#0F172A]">
                ヒント{i + 1}（{h.label}）
              </div>
              <p className="text-[#475569] leading-relaxed">{h.body}</p>
              {i === 2 && exampleAction && (
                <button
                  type="button"
                  onClick={exampleAction.run}
                  className="font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  {exampleAction.label}
                </button>
              )}
            </div>
          ))}
          {revealed < 3 && (
            <button
              type="button"
              onClick={reveal}
              className="font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              ヒント{revealed + 1}（{guide.hints[revealed].label}）を見る
            </button>
          )}
          <div className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={reviewLink.run}
              className="font-medium text-[#2563EB] hover:underline cursor-pointer text-left"
            >
              {reviewLink.label}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------- ② 修正 ---------------------------- */

function PatchPhase({
  progress,
  patch,
  onRecordAttempt,
  onBack,
  onReview,
}: StageLabFrameProps & { onBack: () => void; onReview: () => void }) {
  const [selected, setSelected] = useState<PatchOption["id"] | null>(null);
  const [submitted, setSubmitted] = useState<PatchOption["id"] | null>(null);

  if (!progress.exploited) {
    return (
      <div className="px-5 py-6 rounded-lg border border-slate-200 text-sm text-[#475569] space-y-3">
        <div className="flex items-center gap-2 font-medium text-[#0F172A]">
          <Lock className="w-4 h-4 text-[#64748B]" />
          修正の選択は、脆弱性を再現してから解放されます
        </div>
        <p>まず「再現する」でアプリを操作し、攻撃が実際に成立することを確かめてください。</p>
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> 再現に戻る
        </button>
      </div>
    );
  }

  const submittedObj = submitted ? patch.options.find((o) => o.id === submitted) : null;
  const canSubmit = !!selected && !progress.patched && selected !== submitted;

  const handleSubmit = () => {
    if (!selected || progress.patched) return;
    const chosen = patch.options.find((o) => o.id === selected);
    if (!chosen) return;
    setSubmitted(selected);
    onRecordAttempt(chosen.isCorrect);
    if (chosen.isCorrect) patch.onApplyCorrect();
  };

  return (
    <div className="space-y-5">
      <section className="space-y-1">
        <h2 className="text-sm font-semibold text-[#0F172A]">
          この穴を根本から塞げる修正を1つ選んでください
        </h2>
        <p className="text-xs text-[#64748B]">
          {patch.filePathHint} · 正解で +{patch.points} pts · 何度でも選び直せます（提出回数は記録されます）
        </p>
      </section>

      <div className="space-y-3">
        {patch.options.map((option) => {
          const checked = (progress.patched ? patch.options.find((o) => o.isCorrect)?.id : selected) === option.id;
          return (
            <label
              key={option.id}
              className={`block rounded-lg border px-4 py-4 space-y-3 transition-colors ${
                progress.patched ? "cursor-default" : "cursor-pointer"
              } ${checked ? "border-[#2563EB] bg-[#F8FAFC]" : "border-slate-200 hover:bg-[#F8FAFC]"}`}
            >
              <span className="flex items-start gap-3">
                <input
                  type="radio"
                  name={`patch-${patch.filePathHint}`}
                  checked={checked}
                  disabled={progress.patched}
                  onChange={() => setSelected(option.id)}
                  className="mt-0.5 accent-[#2563EB]"
                />
                <span className="space-y-0.5">
                  <span className="block text-xs font-semibold text-[#0F172A]">
                    {option.id}. {option.title}
                  </span>
                  <span className="block text-xs text-[#64748B]">{option.summary}</span>
                </span>
              </span>
              <DiffBlock lines={option.diffLines} />
            </label>
          );
        })}
      </div>

      {submittedObj && !submittedObj.isCorrect && (
        <div className="px-4 py-3 rounded-md bg-[#FEF2F2] text-xs flex items-start gap-2.5">
          <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-[#DC2626]">
              {submittedObj.id} では脆弱性が残ります
            </div>
            <p className="text-[#475569] leading-relaxed">{submittedObj.reviewFeedback}</p>
          </div>
        </div>
      )}

      {progress.patched && (
        <div className="px-4 py-3 rounded-md bg-[#ECFDF5] text-xs flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-[#065F46] font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            正解です（+{patch.points} pts）。{patch.postPatchHint}
          </span>
          <button
            type="button"
            onClick={onReview}
            className="h-8 px-3 rounded-md bg-[#059669] hover:bg-[#047857] text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            答え合わせと解説を見る <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {!progress.patched && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className={`h-9 px-4 rounded-md text-xs font-medium ${
              canSubmit
                ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                : "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed"
            }`}
          >
            この修正を適用して検証
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------- ③ 解説と対策 ---------------------------- */

function ReviewPhase({
  stageId,
  guide,
  progress,
  app,
  patch,
  explanation,
  digest,
  nextActions,
}: StageLabFrameProps) {
  const { status, copy } = useCopyFeedback();
  const [ruleTab, setRuleTab] = useState<"mdc" | "claude">("mdc");

  const ruleSource = {
    slug: guide.ruleSlug,
    title: digest.cursorRuleTitle,
    cweCode: digest.cweCode,
    markdown: digest.cursorRuleMarkdown,
    globs: guide.ruleGlobs,
  };
  const mdc = buildMdcRule(ruleSource);
  const claude = buildClaudeMd([ruleSource]);
  const ruleText = ruleTab === "mdc" ? mdc : claude;
  const ruleFile = ruleTab === "mdc" ? mdcPath(ruleSource) : "CLAUDE.md";

  const attempts = progress.patchAttempts ?? 1;
  const hints = progress.hintsUsed ?? 0;

  return (
    <article className="space-y-10 text-sm">
      {/* 結果 */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[#0F172A]">答え合わせ</h2>
          <p className="text-xs text-[#64748B]">
            {progress.firstTryCorrect ? "1回目で正解" : `${attempts}回目で正解`} · ヒント {hints}/3 段階使用 · {digest.cweCode}
          </p>
        </div>
        <ul className="space-y-3">
          {patch.options.map((o) => (
            <li key={o.id} className="space-y-2">
              <div className="flex items-start gap-2">
                {o.isCorrect ? (
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    {o.id}. {o.title}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">{o.reviewFeedback}</p>
                </div>
              </div>
              {o.isCorrect && <DiffBlock lines={o.diffLines} />}
            </li>
          ))}
        </ul>
      </section>

      {/* しくみ解説 */}
      <section className="space-y-3 max-w-3xl">
        <h2 className="text-base font-semibold text-[#0F172A]">なぜ起きるのか</h2>
        <h3 className="text-sm font-medium text-[#0F172A]">{explanation.title}</h3>
        <p className="text-sm text-[#475569] leading-7">{explanation.body}</p>
        {explanation.notes.map((n) => (
          <p key={n.label} className="text-sm text-[#475569] leading-7">
            <strong className="font-medium text-[#0F172A]">{n.label}：</strong>
            {n.text}
          </p>
        ))}
        <p className="text-xs text-[#64748B]">
          {digest.cweCode} {digest.cweName} · {digest.owaspRef}
        </p>
      </section>

      {/* 実務での対策 */}
      <section className="space-y-3 max-w-3xl">
        <h2 className="text-base font-semibold text-[#0F172A]">いまの実務での対策</h2>
        <p className="text-sm text-[#0F172A] leading-7">{digest.remediationRule}</p>
        <ol className="list-decimal pl-5 space-y-2 text-sm text-[#475569] leading-7">
          {guide.practiceSteps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        <p className="text-xs text-[#64748B]">影響の目安：{digest.impactScope}</p>
      </section>

      {/* 修正後の動作確認 */}
      <details className="group border-y border-slate-200 py-3">
        <summary className="text-sm font-medium text-[#0F172A] cursor-pointer list-none flex items-center gap-1.5">
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
          修正後のアプリでもう一度攻撃してみる
        </summary>
        <p className="text-xs text-[#64748B] mt-2">{patch.postPatchHint}</p>
        <div className="mt-3 border border-slate-200 rounded-lg overflow-hidden">{app}</div>
      </details>

      {/* AIルール */}
      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#0F172A]">AI コーディング用ルールとして持ち帰る</h2>
          <p className="text-xs text-[#64748B]">
            Cursor は <code className="font-mono">.cursor/rules/*.mdc</code>、Claude Code はリポジトリ直下の{" "}
            <code className="font-mono">CLAUDE.md</code> に置くと、同じ種類の脆弱なコードを書かせにくくなります。マイカルテにも自動保存されています。
          </p>
        </div>
        <div className="rounded-md bg-[#0F172A] text-slate-200 overflow-hidden">
          <div className="px-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center text-[11px] font-mono" role="tablist">
              {(
                [
                  { id: "mdc", label: mdcPath(ruleSource) },
                  { id: "claude", label: "CLAUDE.md" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={ruleTab === t.id}
                  onClick={() => setRuleTab(t.id)}
                  className={`px-2 py-2 cursor-pointer border-b-2 ${
                    ruleTab === t.id ? "border-[#60A5FA] text-white" : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-[11px] py-1.5">
              <button
                type="button"
                onClick={() => copy("rule", ruleText)}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <CopyLabel status={status.rule} idle="コピー" />
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(ruleFile.split("/").pop() ?? ruleFile, ruleText)}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> 保存
              </button>
            </div>
          </div>
          <pre className="p-4 font-mono text-xs whitespace-pre-wrap leading-relaxed code-scroll">{ruleText}</pre>
        </div>
      </section>

      {/* シェアと次の一歩 */}
      <section className="pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={buildXIntentUrl(digest.shareText, { kind: "stage", stageId })}
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3 rounded-md bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" /> Xでシェア <ExternalLink className="w-3 h-3 opacity-75" />
          </a>
          <button
            type="button"
            onClick={() => copy("share", digest.shareText)}
            className="h-9 px-3 rounded-md border border-slate-200 bg-[#FFFFFF] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CopyLabel status={status.share} idle="シェア文をコピー" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {nextActions.map((a, i) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              className={`h-9 px-4 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                i === 0
                  ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                  : "border border-slate-200 bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[#0F172A]"
              }`}
            >
              {a.label} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      </section>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* 標的アプリの外枠（ヘッダ＋状態表示）                                   */
/* ------------------------------------------------------------------ */

export function TargetAppHeader({
  name,
  endpoint,
  patched,
  vulnerableLabel,
  patchedLabel,
}: {
  name: string;
  endpoint: string;
  patched: boolean;
  vulnerableLabel: string;
  patchedLabel: string;
}) {
  return (
    <div className="bg-[#F8FAFC] border-b border-slate-200 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
        <span className="font-medium text-[#0F172A]">{name}</span>
        <span className="font-mono text-[11px] text-[#64748B] break-all">{endpoint}</span>
      </div>
      <span className={`text-[11px] font-medium ${patched ? "text-[#059669]" : "text-[#DC2626]"}`}>
        {patched ? patchedLabel : vulnerableLabel}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 準備中のステージ                                                      */
/* ------------------------------------------------------------------ */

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
  const playable: { id: PlayableStageId; label: string }[] = [
    { id: "0-1", label: "0-1 価格改ざん" },
    { id: "1-2", label: "1-2 公開コードの秘密鍵" },
    { id: "2-1", label: "2-1 他社の請求書が見える（IDOR）" },
    { id: "3-1", label: "3-1 SQLインジェクション" },
  ];
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2 pb-6 border-b border-slate-200">
        <p className="text-xs text-[#64748B]">
          Stage {stage.id} · {stage.cweCode} · 準備中
        </p>
        <h2 className="text-xl font-semibold text-[#0F172A]">{stage.title}</h2>
        <p className="text-sm text-[#475569] leading-relaxed">{stage.summary}</p>
        <p className="text-sm text-[#475569] leading-relaxed">到達目標：{stage.targetOutcome}</p>
      </div>
      <div className="space-y-3">
        <p className="text-sm text-[#0F172A]">このステージは準備中です。いま挑戦できるのは次の4つです。</p>
        <div className="flex flex-wrap gap-2">
          {playable.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => onSelectPlayable(btn.id)}
              className="h-8 px-3 rounded-md border border-slate-200 hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] text-xs text-[#0F172A] cursor-pointer"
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
              インシデント調査（INC-2026-089）を開く <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

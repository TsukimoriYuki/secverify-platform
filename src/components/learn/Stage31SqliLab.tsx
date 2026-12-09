"use client";

import React, { useState } from "react";
import { LogIn, AlertTriangle, ShieldCheck } from "lucide-react";
import { STAGE_31_DATA } from "@/data/curriculumData";
import { analyzeLogin, type SqlSegment } from "@/lib/sqliSimulator";
import {
  StageLabFrame,
  StageLabProps,
  TargetAppHeader,
} from "@/components/learn/StageSharedPanels";

const SQL_KEYWORD_RE = /\b(SELECT|FROM|WHERE|AND|OR|NOT|TRUE|FALSE)\b/g;

/** 組み立てたSQLを「テンプレート / 入力(データ) / 入力(構文に脱出) / コメント」で色分けして描画 */
function SqlSegments({ segments }: { segments: SqlSegment[] }) {
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.state === "comment") {
          return (
            <span key={idx} className="text-slate-500 line-through decoration-slate-500">
              {seg.text}
            </span>
          );
        }
        if (seg.fromInput) {
          return (
            <span
              key={idx}
              className={
                seg.state === "string"
                  ? "text-amber-300"
                  : "bg-rose-500/30 text-rose-100 px-0.5 rounded font-semibold"
              }
            >
              {seg.text}
            </span>
          );
        }
        if (seg.state === "string") {
          return (
            <span key={idx} className="text-emerald-300">
              {seg.text}
            </span>
          );
        }
        const parts = seg.text.split(SQL_KEYWORD_RE);
        return (
          <span key={idx}>
            {parts.map((part, j) =>
              j % 2 === 1 ? (
                <span key={j} className="text-sky-400">
                  {part}
                </span>
              ) : (
                <React.Fragment key={j}>{part}</React.Fragment>
              )
            )}
          </span>
        );
      })}
    </>
  );
}

interface LoginAttempt {
  email: string;
  bypassed: boolean;
  blockedByPatch: boolean;
  status: number;
  message: string;
  user?: { id: string; email: string; role: string };
}

export function Stage31SqliLab(props: StageLabProps) {
  const { progress, onMarkExploited, onCompleteRemediation } = props;
  const patched = progress.patched;
  const [emailInput, setEmailInput] = useState<string>("admin@acmecorp.jp");
  const [passwordInput, setPasswordInput] = useState<string>("wrong-password");
  const [lastAttempt, setLastAttempt] = useState<LoginAttempt | null>(null);

  const handleLogin = (e?: React.FormEvent, overridePatched?: boolean) => {
    e?.preventDefault();
    const isPatchedNow = overridePatched ?? patched;
    const analysis = analyzeLogin(emailInput);

    if (isPatchedNow) {
      setLastAttempt({
        email: emailInput,
        bypassed: false,
        blockedByPatch: analysis.escapedLiteral,
        status: 401,
        message: analysis.escapedLiteral
          ? "HTTP 401 INVALID_CREDENTIALS — プレースホルダ（$1）により、入力はSQLの命令ではなく、ただのメールアドレス文字列として検索されました。"
          : "HTTP 401 INVALID_CREDENTIALS — メールアドレスまたはパスワードが一致しません。",
      });
      return;
    }

    const { outcome } = analysis;
    if (outcome.kind === "bypass") {
      if (!progress.exploited) onMarkExploited();
      setLastAttempt({
        email: emailInput,
        bypassed: true,
        blockedByPatch: false,
        status: 200,
        user: outcome.user,
        message: `HTTP 200 OK — パスワードを知らないまま ${outcome.user.email}（${outcome.user.role}）としてログインされました。`,
      });
      return;
    }
    if (outcome.kind === "error") {
      setLastAttempt({
        email: emailInput,
        bypassed: false,
        blockedByPatch: false,
        status: 500,
        message: `HTTP 500 — DBがSQL構文エラーを返しました（ERROR: ${outcome.message}）。入力が文字データの外に出た証拠です。クォートの数とコメントの位置を見直しましょう。※実運用でDBのエラー文をそのまま返すこと自体も情報漏えいです。`,
      });
      return;
    }
    setLastAttempt({
      email: emailInput,
      bypassed: false,
      blockedByPatch: false,
      status: 401,
      message: analysis.escapedLiteral
        ? "HTTP 401 INVALID_CREDENTIALS — 入力は文字データの外に出ましたが、WHERE 条件が真になりませんでした。下のSQLで、どこまでが文字データでどこからがコメントかを確認してみましょう。"
        : "HTTP 401 INVALID_CREDENTIALS — メールアドレスまたはパスワードが一致しません。",
    });
  };

  const liveEmail = emailInput || "admin@acmecorp.jp";
  const liveAnalysis = analyzeLogin(liveEmail);
  const liveOutcomeLabel =
    liveAnalysis.outcome.kind === "bypass"
      ? `→ WHERE条件が真: ${liveAnalysis.outcome.user.email} の行が返る（認証突破）`
      : liveAnalysis.outcome.kind === "error"
      ? `→ ERROR: ${liveAnalysis.outcome.message}`
      : "→ 一致する行なし（ログイン失敗）";

  const app = (
    <div className="bg-[#FFFFFF]">
      <TargetAppHeader
        name="標的アプリ：社内管理ポータル"
        endpoint="POST /api/auth/login"
        patched={patched}
        vulnerableLabel="修正前（SQLを文字列連結）"
        patchedLabel="修正後（プレースホルダ）"
      />

      {lastAttempt?.bypassed && (
        <div className="bg-[#FEF2F2] px-4 sm:px-5 py-3 flex items-start gap-2.5 text-xs border-b border-red-100">
          <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#DC2626]">管理者としてログインを突破しました。</strong>{" "}
            <span className="text-[#475569]">入力の一部が文字データの外へ出て、SQLの命令として実行されています。</span>
          </span>
        </div>
      )}
      {lastAttempt?.blockedByPatch && (
        <div className="bg-[#ECFDF5] px-4 sm:px-5 py-3 flex items-start gap-2.5 text-xs border-b border-emerald-100">
          <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
          <span className="text-[#065F46]">同じ入力でも、SQLの命令としては解釈されず 401 で拒否されました。</span>
        </div>
      )}

      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={(e) => handleLogin(e)} className="space-y-3 min-w-0">
          <div className="text-sm font-semibold text-[#0F172A]">管理者ログイン</div>
          <div className="space-y-1">
            <label htmlFor="sqli-email" className="text-xs font-medium text-[#0F172A]">
              メールアドレス
            </label>
            <input
              id="sqli-email"
              type="text"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="w-full h-9 px-3 rounded-md border border-slate-300 focus:border-[#2563EB] focus:outline-none text-xs font-mono text-[#0F172A]"
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="sqli-pass" className="text-xs font-medium text-[#0F172A]">
              パスワード（何を入れても構いません）
            </label>
            <input
              id="sqli-pass"
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              className="w-full h-9 px-3 rounded-md border border-slate-300 focus:border-[#2563EB] focus:outline-none text-xs font-mono text-[#0F172A]"
              autoComplete="off"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" /> ログイン
          </button>

          {lastAttempt && (
            <div className="space-y-2 pt-2">
              <p
                className={`px-3 py-2 rounded-md text-xs leading-relaxed ${
                  lastAttempt.bypassed
                    ? "bg-[#FEF2F2] text-[#B91C1C]"
                    : lastAttempt.blockedByPatch
                    ? "bg-[#ECFDF5] text-[#047857]"
                    : "bg-[#F8FAFC] text-[#475569]"
                }`}
              >
                {lastAttempt.message}
              </p>
              {lastAttempt.bypassed && (
                <pre className="p-3 rounded-md bg-[#0F172A] text-rose-200 font-mono text-[11px] overflow-x-auto code-scroll">
                  {JSON.stringify({ authenticated: true, user: lastAttempt.user }, null, 2)}
                </pre>
              )}
            </div>
          )}
        </form>

        <div className="space-y-2 min-w-0">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#0F172A]">サーバーが組み立てるSQL（入力に合わせて更新）</span>
          </div>
          <div className="rounded-md bg-[#0F172A] p-3 font-mono text-xs text-slate-200 leading-6">
            {patched ? (
              <div className="space-y-2">
                <div className="break-all">
                  <span className="text-sky-400">SELECT</span> id, email, role, password_hash{" "}
                  <span className="text-sky-400">FROM</span> users <span className="text-sky-400">WHERE</span>{" "}
                  email = <span className="text-emerald-400 font-semibold">$1</span> LIMIT 1;
                </div>
                <div className="text-slate-400 text-[11px] break-all">
                  $1 = <span className="text-emerald-300">&quot;{liveEmail}&quot;</span>（記号も含めて、ただの文字データ）
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="break-all whitespace-pre-wrap">
                  <SqlSegments segments={liveAnalysis.segments} />
                </div>
                <div
                  className={`text-[11px] ${
                    liveAnalysis.outcome.kind === "bypass"
                      ? "text-rose-300"
                      : liveAnalysis.outcome.kind === "error"
                      ? "text-amber-300"
                      : "text-slate-400"
                  }`}
                >
                  {liveOutcomeLabel}
                </div>
                <div className="pt-1 text-[10px] text-slate-500">
                  凡例: <span className="text-amber-300">入力（データ扱い）</span> ·{" "}
                  <span className="bg-rose-500/30 text-rose-100 px-0.5 rounded">入力（命令として実行）</span> ·{" "}
                  <span className="line-through">コメント（無視される）</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <StageLabFrame
      stageId="3-1"
      guide={STAGE_31_DATA.guide}
      progress={progress}
      app={app}
      exampleAction={{
        label: "入力例をメールアドレス欄にセットする",
        run: () => setEmailInput(STAGE_31_DATA.samplePayload),
      }}
      patch={{
        filePathHint: "src/app/api/auth/login/route.ts",
        points: 180,
        options: STAGE_31_DATA.patchOptions,
        onApplyCorrect: () => {
          onCompleteRemediation();
          handleLogin(undefined, true);
        },
        postPatchHint: `${STAGE_31_DATA.samplePayload} を送っても 401 で拒否されます。`,
      }}
      explanation={{
        title: STAGE_31_DATA.beginnerGuide.analogyTitle,
        body: STAGE_31_DATA.beginnerGuide.analogyBody,
        notes: [{ label: "ビジネスへの影響", text: STAGE_31_DATA.beginnerGuide.businessImpact }],
      }}
      digest={STAGE_31_DATA.digest}
      onRecordHint={props.onRecordHint}
      onRecordAttempt={props.onRecordAttempt}
      onOpenFoundation={props.onOpenFoundation}
      nextActions={[
        { label: "次は1行PR監査で実戦レビュー", onClick: props.onOpenPrAudit },
        { label: "インシデント調査へ", onClick: props.onOpenChallenge },
      ]}
    />
  );
}

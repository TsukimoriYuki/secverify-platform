"use client";

import React, { useState } from "react";
import {
  LogIn,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Database,
} from "lucide-react";
import { STAGE_31_DATA } from "@/data/curriculumData";
import { analyzeLogin, type SqlSegment } from "@/lib/sqliSimulator";
import {
  StagePatchStep,
  StageTakeawayStep,
} from "@/components/learn/StageSharedPanels";

interface Stage31SqliLabProps {
  exploited: boolean;
  patched: boolean;
  onMarkExploited: () => void;
  onCompleteRemediation: () => void;
}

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

export function Stage31SqliLab({
  exploited,
  patched,
  onMarkExploited,
  onCompleteRemediation,
}: Stage31SqliLabProps) {
  const [emailInput, setEmailInput] = useState<string>("admin@acmecorp.jp");
  const [passwordInput, setPasswordInput] = useState<string>("wrong-password");
  const [lastAttempt, setLastAttempt] = useState<{
    email: string;
    bypassed: boolean;
    blockedByPatch: boolean;
    status: number;
    message: string;
    user?: { id: string; email: string; role: string };
  } | null>(null);
  const [rightTab, setRightTab] = useState<"sql" | "patch" | "takeaway">("sql");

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
          ? "HTTP 401 INVALID_CREDENTIALS — プレースホルダ($1)により入力文字列はSQL構文として解釈されず、ただのメールアドレス文字列として検索されました。"
          : "HTTP 401 INVALID_CREDENTIALS — メールアドレスまたはパスワードが一致しません。",
      });
      return;
    }

    const { outcome } = analysis;
    if (outcome.kind === "bypass") {
      if (!exploited) onMarkExploited();
      setLastAttempt({
        email: emailInput,
        bypassed: true,
        blockedByPatch: false,
        status: 200,
        user: outcome.user,
        message: `HTTP 200 OK — 認証バイパス成功。パスワードを知らないまま ${outcome.user.email}（${outcome.user.role}）としてログインされました。`,
      });
      return;
    }

    if (outcome.kind === "error") {
      setLastAttempt({
        email: emailInput,
        bypassed: false,
        blockedByPatch: false,
        status: 500,
        message: `HTTP 500 — DBがSQL構文エラーを返しました（ERROR: ${outcome.message}）。入力が文字列の外に出た証拠です。クォートの数とコメントの位置を見直してみましょう。※実運用でDBエラー文をそのまま返すこと自体も情報漏えいです。`,
      });
      return;
    }

    setLastAttempt({
      email: emailInput,
      bypassed: false,
      blockedByPatch: false,
      status: 401,
      message: analysis.escapedLiteral
        ? "HTTP 401 INVALID_CREDENTIALS — 入力は文字列の外に出ましたが、WHERE条件が真になりませんでした。右ペインのSQLで、どこまでが文字列でどこからがコメントかを確認してみましょう。"
        : `HTTP 401 INVALID_CREDENTIALS — 通常ログインは拒否されました。メールアドレス欄に ${STAGE_31_DATA.samplePayload} を入力して試してください。`,
    });
  };

  const liveEmail = emailInput || "admin@acmecorp.jp";
  const liveAnalysis = analyzeLogin(liveEmail);
  const isLiveInjected = liveAnalysis.escapedLiteral;
  const liveOutcomeLabel =
    liveAnalysis.outcome.kind === "bypass"
      ? `→ WHERE条件が真: ${liveAnalysis.outcome.user.email} の行が返る（認証突破）`
      : liveAnalysis.outcome.kind === "error"
      ? `→ ERROR: ${liveAnalysis.outcome.message}`
      : "→ 一致する行なし（ログイン失敗）";

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
      {/* LEFT PANE: Corporate Admin Login Portal */}
      <section className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 overflow-hidden bg-[#FFFFFF]">
        <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 py-3 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#0F172A]">標的Webアプリ</span>
            <span className="font-mono text-[11px] text-[#64748B]">
              POST /api/auth/login (社内管理ポータル)
            </span>
          </div>
          <span
            className={`font-mono text-[11px] font-medium ${
              patched ? "text-[#059669]" : "text-[#DC2626]"
            }`}
          >
            {patched ? "● PATCHED (プレースホルダ有効)" : "● VULNERABLE (SQL文字列連結)"}
          </span>
        </div>

        {lastAttempt?.bypassed && (
          <div className="shrink-0 bg-[#FEF2F2] border-b border-red-200 px-6 py-3 flex items-start justify-between gap-4 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold text-[#DC2626]">
                  SQLインジェクション（CWE-89）で管理者ログインを突破しました
                </div>
                <p className="text-[#475569]">
                  右ペインの実行SQLを確認してください。入力の一部が文字列の外へ出て、SQLの命令として実行されています。
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRightTab("patch")}
              className="shrink-0 text-xs font-medium text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Step 3へ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {lastAttempt?.blockedByPatch && (
          <div className="shrink-0 bg-[#ECFDF5] border-b border-emerald-200 px-6 py-3 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-[#059669]">
                プリペアドステートメントによりSQLiを完全に無力化しました
              </span>
              <span className="text-[#475569] ml-2">
                入力文字列はSQL構文として実行されず、安全に 401 で拒否されました。
              </span>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-6">
          <div className="pb-4 border-b border-slate-200 space-y-1">
            <div className="text-xs font-mono text-[#64748B]">
              ACMECORP INTERNAL ADMIN PORTAL
            </div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              社内管理者ログイン
            </h2>
            <p className="text-xs text-[#475569]">
              メールアドレス欄にSQLインジェクション文字列{" "}
              <code className="font-mono bg-[#F1F5F9] px-1.5 py-0.5 rounded text-[#DC2626]">
                {STAGE_31_DATA.samplePayload}
              </code>{" "}
              を入力して送信し、右ペインのSQL変化を観察してください。
            </p>
          </div>

          <form onSubmit={(e) => handleLogin(e)} className="space-y-4 max-w-md">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="sqli-email" className="font-semibold text-[#0F172A]">
                  メールアドレス
                </label>
                <button
                  type="button"
                  onClick={() => setEmailInput(STAGE_31_DATA.samplePayload)}
                  className="font-mono text-[11px] text-[#2563EB] hover:underline cursor-pointer"
                >
                  {STAGE_31_DATA.samplePayload} を入力
                </button>
              </div>
              <input
                id="sqli-email"
                type="text"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full h-9 px-3 rounded-md bg-[#FFFFFF] border border-slate-300 focus:border-[#2563EB] focus:outline-none text-xs font-mono text-[#0F172A]"
                spellCheck={false}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sqli-pass" className="text-xs font-semibold text-[#0F172A]">
                パスワード（任意の文字）
              </label>
              <input
                id="sqli-pass"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full h-9 px-3 rounded-md bg-[#FFFFFF] border border-slate-300 focus:border-[#2563EB] focus:outline-none text-xs font-mono text-[#0F172A]"
              />
            </div>

            <button
              type="submit"
              className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>ログインを実行</span>
            </button>
          </form>

          {lastAttempt && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div
                className={`px-4 py-3 rounded-md text-xs ${
                  lastAttempt.bypassed
                    ? "bg-[#FEF2F2] text-[#DC2626] font-medium"
                    : lastAttempt.blockedByPatch
                    ? "bg-[#ECFDF5] text-[#059669] font-medium"
                    : "bg-[#F8FAFC] text-[#475569]"
                }`}
              >
                {lastAttempt.message}
              </div>

              {lastAttempt.bypassed && (
                <pre className="p-4 rounded-md bg-[#0F172A] text-rose-200 font-mono text-[11px] overflow-x-auto code-scroll">
{JSON.stringify({ authenticated: true, user: lastAttempt.user }, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </section>

      {/* RIGHT PANE: Live Assembled SQL Query Inspector + Guide / Patch / Takeaway */}
      <section className="lg:col-span-6 flex flex-col min-h-0 overflow-hidden bg-[#FFFFFF]">
        <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 flex items-center gap-6 h-11">
          {[
            { id: "sql" as const, label: "Step 1–2: 生SQL監視と解説", done: exploited },
            { id: "patch" as const, label: "Step 3: 防御コード修正", done: patched },
            { id: "takeaway" as const, label: "Step 4: カルテ・AI規約", done: patched },
          ].map((tab) => {
            const active = rightTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id)}
                className={`relative h-full flex items-center gap-1.5 text-xs transition-colors cursor-pointer ${
                  active
                    ? "text-[#0F172A] font-semibold"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                <span>{tab.label}</span>
                {tab.done && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
                )}
              </button>
            );
          })}
        </div>

        {rightTab === "sql" && (
          <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-6">
            {/* Live SQL Query Assembly Visualizer */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <Database className="w-4 h-4 text-[#2563EB]" />
                  <span>サーバー内で組み立てられる実行SQL（リアルタイム監視）</span>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    patched
                      ? "text-[#059669]"
                      : isLiveInjected
                      ? "text-[#DC2626]"
                      : "text-[#64748B]"
                  }`}
                >
                  {patched
                    ? "PARAMETERIZED ($1)"
                    : isLiveInjected
                    ? "SQL INJECTION DETECTED"
                    : "RAW STRING CONCAT"}
                </span>
              </div>

              <div className="rounded-md bg-[#0F172A] p-4 font-mono text-xs text-slate-200 overflow-x-auto leading-6 code-scroll">
                {patched ? (
                  <div className="space-y-2">
                    <div>
                      <span className="text-sky-400">SELECT</span> id, email, role, password_hash{" "}
                      <span className="text-sky-400">FROM</span> users{" "}
                      <span className="text-sky-400">WHERE</span> email ={" "}
                      <span className="text-emerald-400 font-semibold">$1</span> LIMIT 1;
                    </div>
                    <div className="text-slate-400 text-[11px]">
                      Bind Params: [<span className="text-emerald-300">&quot;{liveEmail}&quot;</span>]{" "}
                      {"// 記号もただの文字データとして安全に処理"}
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
                    {isLiveInjected && (
                      <div className="text-rose-300 text-[11px]">
                        ⚠ 入力値が文字列リテラルの外へ脱出し、SQL構文として解釈されています
                        {liveAnalysis.commentedOut ? "（後ろのパスワード照合はコメントとして無効化）" : ""}。
                      </div>
                    )}
                    <div className="pt-1 text-[10px] text-slate-500">
                      凡例: <span className="text-amber-300">入力（データ扱い）</span> ·{" "}
                      <span className="bg-rose-500/30 text-rose-100 px-0.5 rounded">入力（命令として実行）</span> ·{" "}
                      <span className="line-through">コメント（無視される）</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Beginner Analogy */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <span className="font-mono text-[11px] text-[#2563EB] font-semibold">
                BEGINNER GUIDE · SQLインジェクションの仕組み
              </span>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                {STAGE_31_DATA.beginnerGuide.analogyTitle}
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                {STAGE_31_DATA.beginnerGuide.analogyBody}
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                <strong className="text-[#0F172A]">ビジネス影響:</strong>{" "}
                {STAGE_31_DATA.beginnerGuide.businessImpact}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setRightTab("patch")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <span>Step 3: プレースホルダによる防御コードを選択する</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {rightTab === "patch" && (
          <StagePatchStep
            filePathHint="src/app/api/auth/login/route.ts"
            points={180}
            patchOptions={STAGE_31_DATA.patchOptions}
            isPatched={patched}
            onApplyCorrectPatch={() => {
              onCompleteRemediation();
              handleLogin(undefined, true);
            }}
            onGoToTakeaway={() => setRightTab("takeaway")}
            postPatchHint={`左ペインで ${STAGE_31_DATA.samplePayload} を再送信しても安全に HTTP 401 で拒否されることを確認できます。`}
          />
        )}

        {rightTab === "takeaway" && (
          <StageTakeawayStep
            digest={STAGE_31_DATA.digest}
            isPatched={patched}
            onGoToPatch={() => setRightTab("patch")}
          />
        )}
      </section>
    </div>
  );
}

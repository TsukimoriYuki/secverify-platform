"use client";

import React, { useState } from "react";
import {
  KeyRound,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Send,
  FileCode2,
} from "lucide-react";
import { STAGE_12_DATA } from "@/data/curriculumData";
import { PlayableStageId } from "@/types/platform";
import {
  StagePatchStep,
  StageTakeawayStep,
} from "@/components/learn/StageSharedPanels";

interface Stage12LabProps {
  exploited: boolean;
  patched: boolean;
  onMarkExploited: () => void;
  onCompleteRemediation: () => void;
  onSelectNextStage: (stageId: PlayableStageId) => void;
}

export function Stage12Lab({
  exploited,
  patched,
  onMarkExploited,
  onCompleteRemediation,
  onSelectNextStage,
}: Stage12LabProps) {
  const [apiKeyInput, setApiKeyInput] = useState<string>("");
  const [responseState, setResponseState] = useState<{
    status: number;
    leaked: boolean;
    blockedByPatch: boolean;
    message: string;
  } | null>(null);
  const [rightTab, setRightTab] = useState<"bundle" | "patch" | "takeaway">("bundle");

  const handleFetchAdminUsers = (e?: React.FormEvent, overridePatched?: boolean) => {
    e?.preventDefault();
    const isPatchedNow = overridePatched ?? patched;
    const key = apiKeyInput.trim();

    if (isPatchedNow) {
      setResponseState({
        status: 401,
        leaked: false,
        blockedByPatch: true,
        message:
          "HTTP 401 UNAUTHORIZED — 静的APIキー認証は廃止されました。サーバー検証済みの super_admin セッションCookieが必要です。",
      });
      return;
    }

    if (key === STAGE_12_DATA.leakedApiKey) {
      if (!exploited) onMarkExploited();
      setResponseState({
        status: 200,
        leaked: true,
        blockedByPatch: false,
        message:
          "HTTP 200 OK — 未ログイン状態のまま、Client Bundleから抽出した管理APIキーで全ユーザー一覧（5件表示 / 全542件）を取得しました。",
      });
    } else {
      setResponseState({
        status: 401,
        leaked: false,
        blockedByPatch: false,
        message:
          "HTTP 401 UNAUTHORIZED — x-admin-api-key が一致しません。右ペインの Client Bundle JS から露出したキーを探して入力してください。",
      });
    }
  };

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
      {/* LEFT PANE: AI-Generated Admin Dashboard Target */}
      <section className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 overflow-hidden bg-[#FFFFFF]">
        <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 py-3 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#0F172A]">標的Webアプリ</span>
            <span className="font-mono text-[11px] text-[#64748B]">
              GET /api/admin/users (未ログイン状態)
            </span>
          </div>
          <span
            className={`font-mono text-[11px] font-medium ${
              patched ? "text-[#059669]" : "text-[#DC2626]"
            }`}
          >
            {patched ? "● PATCHED (セッション認可)" : "● VULNERABLE (露出キー認証)"}
          </span>
        </div>

        {responseState?.leaked && (
          <div className="shrink-0 bg-[#FEF2F2] border-b border-red-200 px-6 py-3 flex items-start justify-between gap-4 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold text-[#DC2626]">
                  公開JS内の秘密鍵露出（CWE-798）による全顧客リスト漏洩を再現
                </div>
                <p className="text-[#475569]">
                  ログインしていない外部から、公開バンドルに含まれていた管理APIキーだけで全ユーザーのメールアドレスを取得できました。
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

        {responseState?.blockedByPatch && (
          <div className="shrink-0 bg-[#ECFDF5] border-b border-emerald-200 px-6 py-3 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
            <div className="text-[#0F172A]">
              <span className="font-semibold text-[#059669]">
                サーバー側セッション検証によりブロックされました（HTTP 401）
              </span>
              <span className="text-[#475569] ml-2">
                露出した静的キーでは管理APIへ一切アクセスできません。
              </span>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-6">
          <div className="pb-4 border-b border-slate-200 space-y-1">
            <div className="text-xs font-mono text-[#64748B]">
              INTERNAL USER DIRECTORY · SESSION: ANONYMOUS (未ログイン)
            </div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              管理ユーザー一覧API 呼び出しテスト
            </h2>
            <p className="text-xs text-[#475569]">
              右ペインの <code className="font-mono text-[#0F172A]">Client Bundle JS</code> に置き忘れられた管理キーを見つけ、下のヘッダ欄へ入力してAPIを実行してください。
            </p>
          </div>

          <form onSubmit={(e) => handleFetchAdminUsers(e)} className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="admin-key-input" className="font-semibold text-[#0F172A]">
                リクエストヘッダ: <code className="font-mono">x-admin-api-key</code>
              </label>
              <button
                type="button"
                onClick={() => setApiKeyInput(STAGE_12_DATA.leakedApiKey)}
                className="font-mono text-[11px] text-[#2563EB] hover:underline cursor-pointer"
              >
                見つけたキーを自動入力
              </button>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center h-9 rounded-md bg-[#FFFFFF] border border-slate-300 focus-within:border-[#2563EB] px-3 gap-2">
                <KeyRound className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                <input
                  id="admin-key-input"
                  type="text"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="sk_live_..."
                  className="w-full bg-transparent text-xs font-mono text-[#0F172A] focus:outline-none"
                  spellCheck={false}
                />
              </div>
              <button
                type="submit"
                className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3 h-3" />
                <span>API実行</span>
              </button>
            </div>
          </form>

          {responseState && !responseState.leaked && (
            <div
              className={`px-4 py-3 rounded-md text-xs font-mono ${
                responseState.blockedByPatch
                  ? "bg-[#ECFDF5] text-[#059669]"
                  : "bg-[#FEF2F2] text-[#DC2626]"
              }`}
            >
              {responseState.message}
            </div>
          )}

          {responseState?.leaked && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#DC2626]">
                  漏洩レスポンス: /api/admin/users (200 OK)
                </span>
                <span className="font-mono text-[11px] text-[#64748B]">
                  5 / 542 accounts shown
                </span>
              </div>
              <div className="overflow-x-auto border-y border-slate-200">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-mono text-[#64748B]">
                      <th className="py-2 px-2">ID</th>
                      <th className="py-2 px-2">氏名</th>
                      <th className="py-2 px-2">メールアドレス</th>
                      <th className="py-2 px-2">ロール</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {STAGE_12_DATA.leakedUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2 px-2 font-mono text-[11px] text-[#64748B]">
                          {u.id}
                        </td>
                        <td className="py-2 px-2 text-[#0F172A]">{u.name}</td>
                        <td className="py-2 px-2 font-mono text-[11px] text-[#DC2626]">
                          {u.email}
                        </td>
                        <td className="py-2 px-2 font-mono text-[11px] text-[#475569]">
                          {u.role}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* RIGHT PANE: Client Bundle JS Inspector + Guide / Patch / Takeaway */}
      <section className="lg:col-span-6 flex flex-col min-h-0 overflow-hidden bg-[#FFFFFF]">
        <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 flex items-center gap-6 h-11">
          {[
            { id: "bundle" as const, label: "Step 1–2: Client Bundle JS & 解説", done: exploited },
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

        {rightTab === "bundle" && (
          <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-6">
            {/* Client Bundle JS Dark Code Inspector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <FileCode2 className="w-4 h-4 text-[#2563EB]" />
                  <span>Client Bundle JS（ブラウザへ配信された公開ファイル）</span>
                </div>
                <span className="font-mono text-[11px] text-[#DC2626]">
                  1 secret exposed
                </span>
              </div>
              <div className="rounded-md bg-[#0F172A] overflow-hidden">
                <div className="px-4 py-2 border-b border-slate-800 text-[11px] font-mono text-slate-400">
                  DevTools -&gt; Sources -&gt; _next/static/chunks/app/admin/dashboard-84f1c2.js
                </div>
                <pre className="p-4 font-mono text-[11px] text-slate-200 overflow-x-auto leading-6 code-scroll">
                  {STAGE_12_DATA.clientBundleCode.split("\n").map((line, i) => {
                    const isSecret = line.includes("sk_live_acme_9941_exposed_key");
                    return (
                      <div
                        key={i}
                        className={
                          isSecret
                            ? "bg-rose-500/20 text-rose-200 -mx-4 px-4 font-semibold"
                            : ""
                        }
                      >
                        {line}
                      </div>
                    );
                  })}
                </pre>
              </div>
            </div>

            {/* Beginner Friendly Explanation */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <span className="font-mono text-[11px] text-[#2563EB] font-semibold">
                BEGINNER GUIDE · なぜ NEXT_PUBLIC_ に秘密鍵を入れてはいけないのか
              </span>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                {STAGE_12_DATA.beginnerGuide.analogyTitle}
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                {STAGE_12_DATA.beginnerGuide.analogyBody}
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                <strong className="text-[#0F172A]">AI開発で頻出する落とし穴:</strong>{" "}
                {STAGE_12_DATA.beginnerGuide.aiPitfallNote}
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                <strong className="text-[#0F172A]">ビジネス影響:</strong>{" "}
                {STAGE_12_DATA.beginnerGuide.businessImpact}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setRightTab("patch")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <span>Step 3: 秘密鍵の隔離とセッション認可へ修正する</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {rightTab === "patch" && (
          <StagePatchStep
            filePathHint="src/app/api/admin/users/route.ts"
            points={130}
            patchOptions={STAGE_12_DATA.patchOptions}
            isPatched={patched}
            onApplyCorrectPatch={() => {
              onCompleteRemediation();
              handleFetchAdminUsers(undefined, true);
            }}
            onGoToTakeaway={() => setRightTab("takeaway")}
            postPatchHint="左ペインで露出したキーのままAPIを実行すると HTTP 401 UNAUTHORIZED で拒否されることを確認できます。"
          />
        )}

        {rightTab === "takeaway" && (
          <StageTakeawayStep
            digest={STAGE_12_DATA.digest}
            isPatched={patched}
            onGoToPatch={() => setRightTab("patch")}
            nextStageId="2-1"
            nextStageLabel="Stage 2-1: IDOR請求書漏洩 (CWE-639)"
            onSelectNextStage={onSelectNextStage}
          />
        )}
      </section>
    </div>
  );
}

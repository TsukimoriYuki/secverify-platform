"use client";

import React, { useState } from "react";
import { KeyRound, AlertTriangle, ShieldCheck, Send } from "lucide-react";
import { STAGE_12_DATA } from "@/data/curriculumData";
import {
  StageLabFrame,
  StageLabProps,
  TargetAppHeader,
} from "@/components/learn/StageSharedPanels";

export function Stage12Lab(props: StageLabProps) {
  const { progress, onMarkExploited, onCompleteRemediation } = props;
  const patched = progress.patched;
  const [apiKeyInput, setApiKeyInput] = useState<string>("");
  const [responseState, setResponseState] = useState<{
    status: number;
    leaked: boolean;
    blockedByPatch: boolean;
    message: string;
  } | null>(null);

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
          "HTTP 401 UNAUTHORIZED — 共有キーによる認証は廃止されました。admin ロールでログインしたセッションが必要です。",
      });
      return;
    }

    if (key === STAGE_12_DATA.leakedApiKey) {
      if (!progress.exploited) onMarkExploited();
      setResponseState({
        status: 200,
        leaked: true,
        blockedByPatch: false,
        message: "HTTP 200 OK",
      });
    } else {
      setResponseState({
        status: 401,
        leaked: false,
        blockedByPatch: false,
        message: "HTTP 401 UNAUTHORIZED — x-admin-api-key が一致しません。",
      });
    }
  };

  const app = (
    <div className="bg-[#FFFFFF]">
      <TargetAppHeader
        name="標的アプリ：社内管理画面（未ログイン）"
        endpoint="GET /api/admin/users"
        patched={patched}
        vulnerableLabel="修正前（共有キーで認証）"
        patchedLabel="修正後（セッションとロールで認可）"
      />

      {responseState?.leaked && (
        <div className="bg-[#FEF2F2] px-4 sm:px-5 py-3 flex items-start gap-2.5 text-xs border-b border-red-100">
          <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#DC2626]">ログインせずに全ユーザー一覧を取得できました。</strong>{" "}
            <span className="text-[#475569]">鍵は誰でもダウンロードできる公開JSの中にありました。</span>
          </span>
        </div>
      )}
      {responseState?.blockedByPatch && (
        <div className="bg-[#ECFDF5] px-4 sm:px-5 py-3 flex items-start gap-2.5 text-xs border-b border-emerald-100">
          <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
          <span className="text-[#065F46]">
            キーを送っても 401 で拒否されました。管理APIはログインセッションとロールでのみ認可されます。
          </span>
        </div>
      )}

      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-2 min-w-0">
          <div className="text-xs font-medium text-[#0F172A]">
            公開JS（ブラウザに配信されたファイル）
          </div>
          <div className="rounded-md bg-[#0F172A] overflow-hidden">
            <div className="px-3 py-1.5 border-b border-slate-800 text-[11px] font-mono text-slate-400 break-all">
              DevTools → Sources → _next/static/chunks/app/admin/dashboard-84f1c2.js
            </div>
            <pre className="p-3 font-mono text-[11px] text-slate-200 overflow-x-auto leading-6 code-scroll">
              {STAGE_12_DATA.clientBundleCode.split("\n").map((line, i) => {
                const reveal = progress.exploited && line.includes(STAGE_12_DATA.leakedApiKey);
                return (
                  <div key={i} className={reveal ? "bg-rose-500/20 text-rose-200 -mx-3 px-3" : ""}>
                    {line || " "}
                  </div>
                );
              })}
            </pre>
          </div>
        </div>

        <div className="space-y-3 min-w-0">
          <form onSubmit={(e) => handleFetchAdminUsers(e)} className="space-y-2">
            <label htmlFor="admin-key-input" className="block text-xs font-medium text-[#0F172A]">
              リクエストヘッダ <code className="font-mono">x-admin-api-key</code>
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 flex items-center h-9 rounded-md border border-slate-300 focus-within:border-[#2563EB] px-3 gap-2">
                <KeyRound className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                <input
                  id="admin-key-input"
                  type="text"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="ヘッダの値を入力"
                  className="w-full min-w-0 bg-transparent text-xs font-mono text-[#0F172A] focus:outline-none"
                  spellCheck={false}
                />
              </div>
              <button
                type="submit"
                className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3 h-3" /> API実行
              </button>
            </div>
          </form>

          {!responseState && (
            <p className="p-3 rounded-md bg-[#F8FAFC] text-xs text-[#64748B]">
              まだ実行していません。応答はここに表示されます。
            </p>
          )}
          {responseState && !responseState.leaked && (
            <p
              className={`px-3 py-2 rounded-md text-xs font-mono ${
                responseState.blockedByPatch ? "bg-[#ECFDF5] text-[#047857]" : "bg-[#F8FAFC] text-[#475569]"
              }`}
            >
              {responseState.message}
            </p>
          )}
          {responseState?.leaked && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[#DC2626]">HTTP 200 OK</span>
                <span className="text-[#64748B]">5件表示 / 全542件</span>
              </div>
              <div className="overflow-x-auto border-y border-slate-200">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] text-[11px] text-[#64748B]">
                      <th className="py-2 px-2 font-medium">氏名</th>
                      <th className="py-2 px-2 font-medium">メールアドレス</th>
                      <th className="py-2 px-2 font-medium">ロール</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {STAGE_12_DATA.leakedUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2 px-2 text-[#0F172A] whitespace-nowrap">{u.name}</td>
                        <td className="py-2 px-2 font-mono text-[11px] text-[#DC2626]">{u.email}</td>
                        <td className="py-2 px-2 font-mono text-[11px] text-[#475569]">{u.role}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <StageLabFrame
      stageId="1-2"
      guide={STAGE_12_DATA.guide}
      progress={progress}
      app={app}
      exampleAction={{
        label: "見つけたキーを入力欄にセットする",
        run: () => setApiKeyInput(STAGE_12_DATA.leakedApiKey),
      }}
      patch={{
        filePathHint: "src/app/api/admin/users/route.ts",
        points: 130,
        options: STAGE_12_DATA.patchOptions,
        onApplyCorrect: () => {
          onCompleteRemediation();
          handleFetchAdminUsers(undefined, true);
        },
        postPatchHint: "漏れたキーで API を呼んでも 401 で拒否されます。",
      }}
      explanation={{
        title: STAGE_12_DATA.beginnerGuide.analogyTitle,
        body: STAGE_12_DATA.beginnerGuide.analogyBody,
        notes: [
          { label: "AI開発で多い落とし穴", text: STAGE_12_DATA.beginnerGuide.aiPitfallNote },
          { label: "ビジネスへの影響", text: STAGE_12_DATA.beginnerGuide.businessImpact },
        ],
      }}
      digest={STAGE_12_DATA.digest}
      onRecordHint={props.onRecordHint}
      onRecordAttempt={props.onRecordAttempt}
      onOpenFoundation={props.onOpenFoundation}
      nextActions={[
        { label: "次は Stage 2-1：他社の請求書が見える穴", onClick: () => props.onSelectStage("2-1") },
      ]}
    />
  );
}

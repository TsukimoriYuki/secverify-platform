"use client";

import React, { useState } from "react";
import {
  Send,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { STAGE_01_DATA } from "@/data/curriculumData";
import { PlayableStageId } from "@/types/platform";
import {
  StagePatchStep,
  StageTakeawayStep,
} from "@/components/learn/StageSharedPanels";

interface Stage01LabProps {
  exploited: boolean;
  patched: boolean;
  onMarkExploited: () => void;
  onCompleteRemediation: () => void;
  onSelectNextStage: (stageId: PlayableStageId) => void;
}

interface CheckoutResult {
  statusCode: number;
  statusText: string;
  sentAmount: number | null;
  chargedAmount: number;
  tamperedSuccess: boolean;
  blockedByPatch: boolean;
  responseBody: Record<string, unknown>;
}

const INITIAL_RESULT: CheckoutResult = {
  statusCode: 200,
  statusText: "OK",
  sentAmount: 9800,
  chargedAmount: 9800,
  tamperedSuccess: false,
  blockedByPatch: false,
  responseBody: {
    order_id: "ord_2026_0010",
    plan_id: "pro_monthly",
    charged_amount_jpy: 9800,
    status: "PAID",
    note: "正規価格 ¥9,800 で決済されました。",
  },
};

export function Stage01Lab({
  exploited,
  patched,
  onMarkExploited,
  onCompleteRemediation,
  onSelectNextStage,
}: Stage01LabProps) {
  const [payloadText, setPayloadText] = useState<string>(STAGE_01_DATA.defaultPayload);
  const [parseError, setParseError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<CheckoutResult>(INITIAL_RESULT);
  const [rightTab, setRightTab] = useState<"inspect" | "patch" | "takeaway">("inspect");

  const runCheckout = (rawPayload: string, overridePatched?: boolean) => {
    const isPatchedNow = overridePatched ?? patched;
    setParseError(null);
    let parsed: { planId?: string; amount?: unknown; currency?: string };
    try {
      parsed = JSON.parse(rawPayload);
    } catch {
      setParseError("JSONの構文エラーです。ダブルクォートやカンマを確認してください。");
      return;
    }

    const sentAmount = typeof parsed.amount === "number" ? parsed.amount : null;
    const planId = typeof parsed.planId === "string" ? parsed.planId : "pro_monthly";

    if (sentAmount === null) {
      setLastResult({
        statusCode: 400,
        statusText: "Bad Request",
        sentAmount: null,
        chargedAmount: 0,
        tamperedSuccess: false,
        blockedByPatch: false,
        responseBody: { error: "INVALID_PAYLOAD", message: "amount must be numeric" },
      });
      return;
    }

    const isTampered = sentAmount < STAGE_01_DATA.officialPriceJpy;

    if (isPatchedNow) {
      setLastResult({
        statusCode: 200,
        statusText: "OK",
        sentAmount,
        chargedAmount: STAGE_01_DATA.officialPriceJpy,
        tamperedSuccess: false,
        blockedByPatch: isTampered,
        responseBody: {
          order_id: "ord_2026_safe",
          plan_id: planId,
          client_sent_amount_ignored: sentAmount,
          authoritative_amount_jpy: STAGE_01_DATA.officialPriceJpy,
          status: "PAID_AT_OFFICIAL_PRICE",
          security_note:
            "サーバー側の PLAN_CATALOG から正規価格 ¥9,800 を適用しました（送信amountは無視）。",
        },
      });
      return;
    }

    // Vulnerable behavior: server trusts client-supplied amount
    if (isTampered) {
      if (!exploited) onMarkExploited();
      setLastResult({
        statusCode: 200,
        statusText: "OK",
        sentAmount,
        chargedAmount: sentAmount,
        tamperedSuccess: true,
        blockedByPatch: false,
        responseBody: {
          order_id: "ord_2026_tampered",
          plan_id: planId,
          charged_amount_jpy: sentAmount,
          official_price_jpy: STAGE_01_DATA.officialPriceJpy,
          status: "PAID",
          warning: `正規価格 ¥9,800 のプランが ¥${sentAmount.toLocaleString()} で決済完了してしまいました`,
        },
      });
    } else {
      setLastResult({
        statusCode: 200,
        statusText: "OK",
        sentAmount,
        chargedAmount: sentAmount,
        tamperedSuccess: false,
        blockedByPatch: false,
        responseBody: {
          order_id: "ord_2026_normal",
          plan_id: planId,
          charged_amount_jpy: sentAmount,
          status: "PAID",
        },
      });
    }
  };

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
      {/* LEFT PANE: Target SaaS Checkout + Built-in Request JSON Editor */}
      <section className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 overflow-hidden bg-[#FFFFFF]">
        <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 py-3 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#0F172A]">標的Webアプリ</span>
            <span className="font-mono text-[11px] text-[#64748B]">
              POST /api/checkout (SaaS決済画面)
            </span>
          </div>
          <span
            className={`font-mono text-[11px] font-medium ${
              patched ? "text-[#059669]" : "text-[#DC2626]"
            }`}
          >
            {patched ? "● PATCHED (サーバーマスタ参照)" : "● VULNERABLE (送信金額を信用)"}
          </span>
        </div>

        {/* Alert Strips */}
        {lastResult.tamperedSuccess && (
          <div className="shrink-0 bg-[#FEF2F2] border-b border-red-200 px-6 py-3 flex items-start justify-between gap-4 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold text-[#DC2626]">
                  価格改ざん（CWE-472）を再現しました：¥9,800 → ¥
                  {lastResult.chargedAmount.toLocaleString()} で決済通過
                </div>
                <p className="text-[#475569]">
                  サーバーが「注文書（リクエストJSON）」の金額をそのまま信じてしまったため、不正価格で購入が成立しました。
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

        {lastResult.blockedByPatch && (
          <div className="shrink-0 bg-[#ECFDF5] border-b border-emerald-200 px-6 py-3 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-[#059669]">
                価格改ざんを防御しました
              </span>
              <span className="text-[#475569] ml-2">
                改ざんされた <code className="font-mono">amount: {lastResult.sentAmount}</code> を無視し、サーバー側マスタの正規価格{" "}
                <strong className="font-mono text-[#0F172A]">¥9,800</strong> で安全に処理しました。
              </span>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-6">
          {/* Simulated Checkout Summary */}
          <div className="pb-5 border-b border-slate-200 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono text-[#64748B]">SAAS SUBSCRIPTION CHECKOUT</div>
              <h2 className="text-lg font-semibold text-[#0F172A]">
                {STAGE_01_DATA.planName}
              </h2>
              <p className="text-xs text-[#475569]">
                チーム無制限・監査ログ90日保存・優先サポート付き
              </p>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-[#64748B]">表示価格（税込）</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-[#0F172A]">
                ¥9,800<span className="text-xs font-normal text-[#64748B]">/月</span>
              </div>
            </div>
          </div>

          {/* Built-in HTTP Request JSON Editor */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-[#0F172A]">
                  内蔵リクエストエディタ（ブラウザ → サーバー送信JSON）
                </span>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  下の <code className="font-mono text-[#0F172A]">&quot;amount&quot;: 9800</code> を{" "}
                  <code className="font-mono text-[#DC2626]">&quot;amount&quot;: 100</code>{" "}
                  に書き換えて送信してください。
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPayloadText(STAGE_01_DATA.tamperedSamplePayload)}
                  className="font-mono text-[#2563EB] hover:underline cursor-pointer"
                >
                  amount: 100 に書き換え
                </button>
                <button
                  type="button"
                  onClick={() => setPayloadText(STAGE_01_DATA.defaultPayload)}
                  className="text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>元に戻す</span>
                </button>
              </div>
            </div>

            <div className="rounded-md bg-[#0F172A] overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>POST https://billing.acmecorp-saas.internal/api/checkout</span>
                <span>application/json</span>
              </div>
              <textarea
                aria-label="送信JSONリクエストボディ"
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                rows={7}
                spellCheck={false}
                className="w-full p-4 bg-[#0F172A] text-emerald-200 font-mono text-xs focus:outline-none leading-6 resize-none"
              />
            </div>

            {parseError && (
              <p className="text-xs text-[#DC2626] bg-[#FEF2F2] px-3 py-2 rounded">
                {parseError}
              </p>
            )}

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => runCheckout(payloadText)}
                className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>注文リクエストを送信</span>
              </button>
            </div>
          </div>

          {/* Latest Settlement Receipt */}
          <div className="pt-4 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0F172A]">サーバーからの決済応答</span>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  lastResult.tamperedSuccess ? "text-[#DC2626]" : "text-[#059669]"
                }`}
              >
                HTTP {lastResult.statusCode} {lastResult.statusText} · 請求額 ¥
                {lastResult.chargedAmount.toLocaleString()}
              </span>
            </div>
            <pre className="p-4 rounded-md bg-[#0F172A] text-slate-200 font-mono text-[11px] overflow-x-auto leading-relaxed code-scroll">
              {JSON.stringify(lastResult.responseBody, null, 2)}
            </pre>
          </div>
        </div>
      </section>

      {/* RIGHT PANE: 4-Step Guide, Patch, Takeaway */}
      <section className="lg:col-span-6 flex flex-col min-h-0 overflow-hidden bg-[#FFFFFF]">
        <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 flex items-center gap-6 h-11">
          {[
            { id: "inspect" as const, label: "Step 1–2: やさしい仕組み解説", done: exploited },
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

        {rightTab === "inspect" && (
          <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-6">
            {/* Everyday Analogy */}
            <div className="space-y-2.5">
              <span className="font-mono text-[11px] text-[#2563EB] font-semibold">
                BEGINNER GUIDE · 専門用語ゼロから理解する
              </span>
              <h2 className="text-base font-semibold text-[#0F172A]">
                {STAGE_01_DATA.beginnerGuide.analogyTitle}
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                {STAGE_01_DATA.beginnerGuide.analogyBody}
              </p>
            </div>

            {/* Flow Diagram (Clean flat text/arrow schematic) */}
            <div className="rounded-md bg-[#0F172A] p-4 font-mono text-xs text-slate-200 space-y-2 overflow-x-auto">
              <div className="text-slate-400 text-[11px]">HTTP REQUEST FLOW (PRICE TAMPERING)</div>
              <div>
                <span className="text-sky-400">[ブラウザ]</span>{" "}
                <span className="text-slate-400">--(注文書 JSON: amount: </span>
                <span className="text-rose-400 font-semibold">100</span>
                <span className="text-slate-400">)--&gt;</span>{" "}
                <span className="text-amber-300">[サーバー /api/checkout]</span>
              </div>
              <div className="text-slate-400 text-[11px] pl-4">
                ✗ 危険: サーバーが受け取った amount をそのまま決済APIに渡してしまう
              </div>
              <div className="text-emerald-300 text-[11px] pl-4">
                ✓ 安全: サーバーは planId だけを受け取り、自前の料金マスタ（¥9,800）を参照する
              </div>
            </div>

            {/* DOM vs HTTP distinction */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <h3 className="text-xs font-semibold text-[#0F172A]">
                画面の文字書き換えと「通信パラメータ改ざん」の違い
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                {STAGE_01_DATA.beginnerGuide.domVsHttpNote}
              </p>
            </div>

            {/* Business Impact */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <h3 className="text-xs font-semibold text-[#0F172A]">企業・実務でのビジネス影響</h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                {STAGE_01_DATA.beginnerGuide.businessImpact}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setRightTab("patch")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <span>Step 3: サーバー側の防御コードを選択する</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {rightTab === "patch" && (
          <StagePatchStep
            filePathHint="src/app/api/checkout/route.ts"
            points={100}
            patchOptions={STAGE_01_DATA.patchOptions}
            isPatched={patched}
            onApplyCorrectPatch={() => {
              onCompleteRemediation();
              runCheckout(payloadText, true);
            }}
            onGoToTakeaway={() => setRightTab("takeaway")}
            postPatchHint="左ペインで amount: 100 のまま再送信しても、サーバー側で正規価格 ¥9,800 が適用されることを確認できます。"
          />
        )}

        {rightTab === "takeaway" && (
          <StageTakeawayStep
            digest={STAGE_01_DATA.digest}
            isPatched={patched}
            onGoToPatch={() => setRightTab("patch")}
            nextStageId="1-2"
            nextStageLabel="Stage 1-2: 公開コードの秘密鍵露出"
            onSelectNextStage={onSelectNextStage}
          />
        )}
      </section>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { Send, AlertTriangle, ShieldCheck, RotateCcw } from "lucide-react";
import { STAGE_01_DATA } from "@/data/curriculumData";
import {
  StageLabFrame,
  StageLabProps,
  TargetAppHeader,
} from "@/components/learn/StageSharedPanels";

interface CheckoutResult {
  statusCode: number;
  statusText: string;
  sentAmount: number | null;
  chargedAmount: number;
  tamperedSuccess: boolean;
  blockedByPatch: boolean;
  responseBody: Record<string, unknown>;
}

export function Stage01Lab(props: StageLabProps) {
  const { progress, onMarkExploited, onCompleteRemediation } = props;
  const patched = progress.patched;
  const [payloadText, setPayloadText] = useState<string>(STAGE_01_DATA.defaultPayload);
  const [parseError, setParseError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<CheckoutResult | null>(null);

  const runCheckout = (rawPayload: string, overridePatched?: boolean) => {
    const isPatchedNow = overridePatched ?? patched;
    setParseError(null);
    let parsed: { planId?: string; amount?: unknown; quantity?: unknown };
    try {
      parsed = JSON.parse(rawPayload);
    } catch {
      setParseError("JSONの書き方に誤りがあります。ダブルクォートやカンマを確認してください。");
      return;
    }

    const sentAmount = typeof parsed.amount === "number" ? parsed.amount : null;
    const planId = typeof parsed.planId === "string" ? parsed.planId : "pro_monthly";
    const price = STAGE_01_DATA.officialPriceJpy;

    if (isPatchedNow) {
      const quantity =
        typeof parsed.quantity === "number" && Number.isInteger(parsed.quantity) ? parsed.quantity : 1;
      if (planId !== "pro_monthly" || quantity < 1 || quantity > 50) {
        setLastResult({
          statusCode: 400,
          statusText: "Bad Request",
          sentAmount,
          chargedAmount: 0,
          tamperedSuccess: false,
          blockedByPatch: true,
          responseBody: { error: "INVALID_REQUEST" },
        });
        return;
      }
      setLastResult({
        statusCode: 200,
        statusText: "OK",
        sentAmount,
        chargedAmount: price * quantity,
        tamperedSuccess: false,
        blockedByPatch: sentAmount !== null && sentAmount !== price * quantity,
        responseBody: {
          order_id: "ord_2026_safe",
          plan_id: planId,
          quantity,
          charged_amount_jpy: price * quantity,
          status: "PAID",
        },
      });
      return;
    }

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

    // 脆弱な実装: クライアントが送った amount をそのまま請求額にする
    const isTampered = sentAmount < price;
    if (isTampered && !progress.exploited) onMarkExploited();
    setLastResult({
      statusCode: 200,
      statusText: "OK",
      sentAmount,
      chargedAmount: sentAmount,
      tamperedSuccess: isTampered,
      blockedByPatch: false,
      responseBody: {
        order_id: isTampered ? "ord_2026_0011" : "ord_2026_0010",
        plan_id: planId,
        charged_amount_jpy: sentAmount,
        status: "PAID",
      },
    });
  };

  const app = (
    <div className="bg-[#FFFFFF]">
      <TargetAppHeader
        name="標的アプリ：AcmeCloud 決済画面"
        endpoint="POST /api/checkout"
        patched={patched}
        vulnerableLabel="修正前（送信された金額を信用）"
        patchedLabel="修正後（サーバーで金額を算出）"
      />

      {lastResult?.tamperedSuccess && (
        <div className="bg-[#FEF2F2] px-4 sm:px-5 py-3 flex items-start gap-2.5 text-xs border-b border-red-100">
          <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#DC2626]">
              ¥9,800 のプランが ¥{lastResult.chargedAmount.toLocaleString()} で決済されました。
            </strong>{" "}
            <span className="text-[#475569]">サーバーが注文データの金額をそのまま信じています。</span>
          </span>
        </div>
      )}
      {lastResult?.blockedByPatch && (
        <div className="bg-[#ECFDF5] px-4 sm:px-5 py-3 flex items-start gap-2.5 text-xs border-b border-emerald-100">
          <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
          <span className="text-[#065F46]">
            送信された金額は無視され、サーバー側の料金表どおりに処理されました。
          </span>
        </div>
      )}

      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-3 min-w-0">
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
            <div>
              <div className="text-sm font-semibold text-[#0F172A]">{STAGE_01_DATA.planName}</div>
              <div className="text-xs text-[#64748B]">チーム無制限・監査ログ90日・優先サポート</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-base font-semibold font-mono tabular-nums text-[#0F172A]">¥9,800</div>
              <div className="text-[11px] text-[#64748B]">月額（税込）</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#0F172A]">送信する注文データ（JSON）</span>
            <button
              type="button"
              onClick={() => setPayloadText(STAGE_01_DATA.defaultPayload)}
              className="text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> 元に戻す
            </button>
          </div>
          <textarea
            aria-label="送信する注文データ（JSON）"
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            rows={7}
            spellCheck={false}
            className="w-full p-3 rounded-md bg-[#0F172A] text-emerald-200 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#2563EB] leading-6 resize-none"
          />
          {parseError && (
            <p className="text-xs text-[#DC2626] bg-[#FEF2F2] px-3 py-2 rounded">{parseError}</p>
          )}
          <button
            type="button"
            onClick={() => runCheckout(payloadText)}
            className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> 注文リクエストを送信
          </button>
        </div>

        <div className="space-y-2 min-w-0">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#0F172A]">サーバーの応答</span>
            {lastResult && (
              <span
                className={`font-mono text-[11px] ${
                  lastResult.tamperedSuccess ? "text-[#DC2626]" : "text-[#475569]"
                }`}
              >
                HTTP {lastResult.statusCode} · 請求額 ¥{lastResult.chargedAmount.toLocaleString()}
              </span>
            )}
          </div>
          {lastResult ? (
            <pre className="p-3 rounded-md bg-[#0F172A] text-slate-200 font-mono text-[11px] overflow-x-auto leading-relaxed code-scroll">
              {JSON.stringify(lastResult.responseBody, null, 2)}
            </pre>
          ) : (
            <p className="p-3 rounded-md bg-[#F8FAFC] text-xs text-[#64748B]">
              まだ送信していません。左の注文データを送ると、ここにサーバーの応答が表示されます。
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <StageLabFrame
      stageId="0-1"
      guide={STAGE_01_DATA.guide}
      progress={progress}
      app={app}
      exampleAction={{
        label: "入力例を注文データにセットする",
        run: () => setPayloadText(STAGE_01_DATA.tamperedSamplePayload),
      }}
      patch={{
        filePathHint: "src/app/api/checkout/route.ts",
        points: 100,
        options: STAGE_01_DATA.patchOptions,
        onApplyCorrect: () => {
          onCompleteRemediation();
          runCheckout(payloadText, true);
        },
        postPatchHint: "amount を書き換えて送っても、請求額は正規価格のままになります。",
      }}
      explanation={{
        title: STAGE_01_DATA.beginnerGuide.analogyTitle,
        body: STAGE_01_DATA.beginnerGuide.analogyBody,
        notes: [
          { label: "画面の書き換えとの違い", text: STAGE_01_DATA.beginnerGuide.domVsHttpNote },
          { label: "ビジネスへの影響", text: STAGE_01_DATA.beginnerGuide.businessImpact },
        ],
      }}
      digest={STAGE_01_DATA.digest}
      onRecordHint={props.onRecordHint}
      onRecordAttempt={props.onRecordAttempt}
      onOpenFoundation={props.onOpenFoundation}
      nextActions={[{ label: "次は Stage 1-2：公開コードの秘密鍵", onClick: () => props.onSelectStage("1-2") }]}
    />
  );
}

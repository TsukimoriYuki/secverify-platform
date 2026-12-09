"use client";

import React, { useState } from "react";
import { RotateCw, Send, AlertTriangle, Lock, ShieldCheck, ChevronDown } from "lucide-react";
import {
  AUTHENTICATED_USER,
  INVOICE_DATABASE,
  MOCK_JWT_DECODED,
  MOCK_JWT_TOKEN,
} from "@/data/learnData";
import { STAGE_21_DATA } from "@/data/curriculumData";
import { HttpExchange, InvoiceRecord } from "@/types/platform";
import {
  StageLabFrame,
  StageLabProps,
  TargetAppHeader,
} from "@/components/learn/StageSharedPanels";

const BASE_ORIGIN = "https://billing.acmecorp-saas.internal";

function formatJpy(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

function nowTimeString(): string {
  return new Date().toTimeString().slice(0, 8);
}

const NOT_FOUND_BODY = { error: "NOT_FOUND", message: "Invoice not found." };

function buildExchange(
  rawUrl: string,
  isPatched: boolean,
  seq: number,
  timestampOverride?: string
): { exchange: HttpExchange; invoice: InvoiceRecord | null } {
  const timestamp = timestampOverride ?? nowTimeString();
  const trimmed = rawUrl.trim();
  const pathMatch = trimmed.match(/\/api\/invoices\/([^?\s/]+)/);
  const requestedId = pathMatch ? pathMatch[1] : "";
  const path = pathMatch
    ? `/api/invoices/${requestedId}`
    : trimmed.replace(BASE_ORIGIN, "") || "/api/invoices/";
  const fullUrl = trimmed.startsWith("http")
    ? trimmed
    : `${BASE_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;

  const requestHeaders: Record<string, string> = {
    Host: "billing.acmecorp-saas.internal",
    Authorization: `Bearer ${MOCK_JWT_TOKEN}`,
    Accept: "application/json",
    "X-Request-Id": `req_8821_${String(seq).padStart(4, "0")}`,
  };
  const baseResponseHeaders: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  };

  const make = (
    statusCode: number,
    statusText: string,
    body: Record<string, unknown>,
    extra: Partial<HttpExchange> = {}
  ): HttpExchange => ({
    id: `ex-${seq}`,
    timestamp,
    method: "GET",
    url: fullUrl,
    path,
    invoiceIdRequested: requestedId || "(invalid)",
    statusCode,
    statusText,
    latencyMs: 20,
    responseBytes: JSON.stringify(body).length,
    requestHeaders,
    responseHeaders: baseResponseHeaders,
    responseBody: body,
    isCrossTenantLeak: false,
    wasBlockedByPatch: false,
    ...extra,
  });

  if (!requestedId || !/^\d+$/.test(requestedId)) {
    return {
      invoice: null,
      exchange: make(400, "Bad Request", {
        error: "BAD_REQUEST",
        message: "Expected numeric ID under /api/invoices/:id",
      }),
    };
  }

  const record = INVOICE_DATABASE[requestedId];
  const isForeignTenant = !!record && record.tenantId !== AUTHENTICATED_USER.tenantId;

  // 修正後: 他社の請求書も、存在しない請求書も、同じ 404（存在の有無を外に漏らさない）
  if (!record || (isForeignTenant && isPatched)) {
    return {
      invoice: null,
      exchange: make(404, "Not Found", NOT_FOUND_BODY, {
        wasBlockedByPatch: isForeignTenant && isPatched,
      }),
    };
  }

  const body = {
    invoice_id: Number(record.id),
    invoice_number: record.invoiceNumber,
    tenant_id: record.tenantId,
    tenant_name: record.tenantName,
    billing_contact: record.billingContact,
    billing_email: record.billingEmail,
    billing_address: record.billingAddress,
    corporate_number: record.corporateTaxId,
    status: record.status,
    payment_method: record.paymentMethod,
    total_jpy: record.totalJpy,
    internal_notes: record.internalNotes,
  };
  return {
    invoice: record,
    exchange: make(200, "OK", body, { isCrossTenantLeak: isForeignTenant }),
  };
}

const INITIAL_BUILD = buildExchange(`${BASE_ORIGIN}/api/invoices/1042`, false, 1, "13:40:12");

export function Stage21IdorLab(props: StageLabProps) {
  const { progress, onMarkExploited, onCompleteRemediation } = props;
  const patched = progress.patched;
  const [seq, setSeq] = useState(1);
  const [urlInput, setUrlInput] = useState<string>(`${BASE_ORIGIN}/api/invoices/1042`);
  const [currentInvoice, setCurrentInvoice] = useState<InvoiceRecord | null>(INITIAL_BUILD.invoice);
  const [currentExchange, setCurrentExchange] = useState<HttpExchange>(INITIAL_BUILD.exchange);
  const [showDecodedJwt, setShowDecodedJwt] = useState<boolean>(false);

  const sendRequest = (targetUrl: string, overridePatched?: boolean) => {
    const patchedState = overridePatched ?? patched;
    const nextSeq = seq + 1;
    setSeq(nextSeq);
    const { exchange, invoice } = buildExchange(targetUrl, patchedState, nextSeq);
    setUrlInput(exchange.url);
    setCurrentExchange(exchange);
    setCurrentInvoice(invoice);
    if (exchange.isCrossTenantLeak && !progress.exploited) onMarkExploited();
  };

  const app = (
    <div className="bg-[#FFFFFF]">
      <TargetAppHeader
        name="標的アプリ：AcmeCloud 請求ポータル"
        endpoint={`ログイン中: ${AUTHENTICATED_USER.tenantName}（${AUTHENTICATED_USER.tenantId}）`}
        patched={patched}
        vulnerableLabel="修正前（IDだけで取得）"
        patchedLabel="修正後（自社の請求書のみ・他は404）"
      />

      <div className="px-4 sm:px-5 py-3 border-b border-slate-200">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendRequest(urlInput);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => sendRequest(urlInput)}
            className="h-9 w-9 shrink-0 rounded-md border border-slate-200 hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569] cursor-pointer"
            title="再送信"
            aria-label="再送信"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <div className="flex-1 min-w-0 flex items-center h-9 rounded-md border border-slate-300 focus-within:border-[#2563EB] px-3 gap-2">
            <Lock className="w-3.5 h-3.5 text-[#059669] shrink-0" />
            <span className="text-[11px] font-mono text-[#64748B] shrink-0">GET</span>
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              aria-label="リクエストURL"
              className="w-full min-w-0 bg-transparent text-xs font-mono text-[#0F172A] focus:outline-none"
              spellCheck={false}
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 shrink-0 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3 h-3" /> Send
          </button>
        </form>
      </div>

      {currentExchange.isCrossTenantLeak && (
        <div className="bg-[#FEF2F2] px-4 sm:px-5 py-3 flex items-start gap-2.5 text-xs border-b border-red-100">
          <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#DC2626]">他社（{currentInvoice?.tenantId}）の請求書が表示されました。</strong>{" "}
            <span className="text-[#475569]">ログイン中のあなたは {AUTHENTICATED_USER.tenantId} です。</span>
          </span>
        </div>
      )}
      {currentExchange.wasBlockedByPatch && (
        <div className="bg-[#ECFDF5] px-4 sm:px-5 py-3 flex items-start gap-2.5 text-xs border-b border-emerald-100">
          <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
          <span className="text-[#065F46]">
            他社の請求書は「存在しない請求書」と同じ 404 になりました。IDが存在するかどうかも外からは分かりません。
          </span>
        </div>
      )}

      <div className="p-4 sm:p-5 space-y-5">
        {currentInvoice ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold font-mono text-[#0F172A]">
                    {currentInvoice.invoiceNumber}
                  </h3>
                  <span className="text-[11px] text-[#64748B]">{currentInvoice.status}</span>
                </div>
                <div className="text-sm text-[#475569]">
                  請求先: <span className="font-medium text-[#0F172A]">{currentInvoice.tenantName}</span>{" "}
                  <span
                    className={`font-mono text-xs ${
                      currentExchange.isCrossTenantLeak ? "text-[#DC2626] font-semibold" : "text-[#64748B]"
                    }`}
                  >
                    ({currentInvoice.tenantId})
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[#64748B]">請求合計（税込）</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-[#0F172A]">
                  {formatJpy(currentInvoice.totalJpy)}
                </div>
              </div>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 py-4 border-y border-slate-200 text-xs">
              <div>
                <dt className="text-[#64748B] mb-0.5">担当者 / メール</dt>
                <dd className="text-[#0F172A]">{currentInvoice.billingContact}</dd>
                <dd className="font-mono text-[11px] text-[#475569] break-all">{currentInvoice.billingEmail}</dd>
              </div>
              <div>
                <dt className="text-[#64748B] mb-0.5">決済手段</dt>
                <dd className="text-[#0F172A]">{currentInvoice.paymentMethod}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[#64748B] mb-0.5">社内メモ</dt>
                <dd
                  className={`leading-relaxed ${
                    currentExchange.isCrossTenantLeak ? "text-[#B91C1C]" : "text-[#475569]"
                  }`}
                >
                  {currentInvoice.internalNotes}
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="font-mono text-sm font-semibold text-[#0F172A]">
              HTTP {currentExchange.statusCode} {currentExchange.statusText}
            </div>
            <pre className="p-3 rounded-md bg-[#0F172A] text-slate-200 text-xs font-mono overflow-x-auto code-scroll">
              {JSON.stringify(currentExchange.responseBody, null, 2)}
            </pre>
          </div>
        )}

        <details className="group">
          <summary className="text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer list-none inline-flex items-center gap-1">
            <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
            開発者ツールで通信の中身を見る
          </summary>
          <div className="mt-3 space-y-2">
            <div className="rounded-md bg-[#0F172A] text-slate-200 overflow-hidden">
              <div className="px-3 py-1.5 border-b border-slate-800 text-[11px] font-mono text-slate-400">
                {currentExchange.method} {currentExchange.path} → {currentExchange.statusCode}
              </div>
              <div className="p-3 font-mono text-[11px] space-y-1 overflow-x-auto code-scroll">
                {Object.entries(currentExchange.requestHeaders).map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="text-slate-400 shrink-0">{k}:</span>
                    <span className={`break-all ${k === "Authorization" ? "text-amber-300" : ""}`}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDecodedJwt((v) => !v)}
              className="text-xs text-[#2563EB] hover:underline cursor-pointer"
            >
              {showDecodedJwt ? "JWT の中身を隠す" : "Authorization の JWT をデコードして中身を見る"}
            </button>
            {showDecodedJwt && (
              <pre className="p-3 rounded-md bg-[#0F172A] text-emerald-300 font-mono text-[11px] overflow-x-auto code-scroll">
                {JSON.stringify(MOCK_JWT_DECODED, null, 2)}
              </pre>
            )}
          </div>
        </details>
      </div>
    </div>
  );

  return (
    <StageLabFrame
      stageId="2-1"
      guide={STAGE_21_DATA.guide}
      progress={progress}
      app={app}
      exampleAction={{
        label: "/api/invoices/1041 を開く",
        run: () => sendRequest(`${BASE_ORIGIN}/api/invoices/1041`),
      }}
      patch={{
        filePathHint: "src/routes/invoices.ts",
        points: 150,
        options: STAGE_21_DATA.patchOptions,
        onApplyCorrect: () => {
          onCompleteRemediation();
          if (currentExchange.invoiceIdRequested !== "1042") sendRequest(urlInput, true);
        },
        postPatchHint:
          "/api/invoices/1041（他社）と /api/invoices/9999（存在しない）が、どちらも同じ 404 になることを確かめられます。",
      }}
      explanation={{
        title: STAGE_21_DATA.beginnerGuide.analogyTitle,
        body: STAGE_21_DATA.beginnerGuide.analogyBody,
        notes: [
          {
            label: "403 ではなく 404 にする理由",
            text: "「他社の請求書なら 403、存在しなければ 404」と出し分けると、攻撃者は番号を順に試すだけで『どの ID が実在するか』を割り出せます。権限がない場合も存在しない場合も同じ 404 にすれば、存在の有無そのものが漏れません。",
          },
          { label: "ビジネスへの影響", text: STAGE_21_DATA.beginnerGuide.businessImpact },
        ],
      }}
      digest={STAGE_21_DATA.digest}
      onRecordHint={props.onRecordHint}
      onRecordAttempt={props.onRecordAttempt}
      onOpenFoundation={props.onOpenFoundation}
      nextActions={[
        { label: "次は Stage 3-1：SQLインジェクション", onClick: () => props.onSelectStage("3-1") },
      ]}
    />
  );
}

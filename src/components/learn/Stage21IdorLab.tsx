"use client";

import React, { useState } from "react";
import {
  RotateCw,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Lock,
  KeyRound,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import {
  AUTHENTICATED_USER,
  INVOICE_DATABASE,
  MOCK_JWT_DECODED,
  MOCK_JWT_TOKEN,
} from "@/data/learnData";
import { STAGE_21_DATA } from "@/data/curriculumData";
import { HttpExchange, InvoiceRecord, PlayableStageId } from "@/types/platform";
import {
  StagePatchStep,
  StageTakeawayStep,
} from "@/components/learn/StageSharedPanels";

interface Stage21IdorLabProps {
  exploited: boolean;
  patched: boolean;
  onMarkExploited: () => void;
  onCompleteRemediation: () => void;
  onSelectNextStage: (stageId: PlayableStageId) => void;
}

const BASE_ORIGIN = "https://billing.acmecorp-saas.internal";

function formatJpy(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

function nowTimeString(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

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
    "User-Agent": "SecVerify-LabBrowser/2.4",
  };

  const baseResponseHeaders: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-Trace-Id": `trc_ac9f${String(seq).padStart(3, "0")}`,
    "Cache-Control": "no-store",
  };

  if (!requestedId || !/^\d+$/.test(requestedId)) {
    const body = {
      error: "BAD_REQUEST",
      message: "Invalid invoice identifier. Expected numeric ID under /api/invoices/:id",
      requestedPath: path,
    };
    const jsonStr = JSON.stringify(body);
    return {
      invoice: null,
      exchange: {
        id: `ex-${seq}`,
        timestamp,
        method: "GET",
        url: fullUrl,
        path,
        invoiceIdRequested: requestedId || "(invalid)",
        statusCode: 400,
        statusText: "Bad Request",
        latencyMs: 14,
        responseBytes: jsonStr.length,
        requestHeaders,
        responseHeaders: baseResponseHeaders,
        responseBody: body,
        isCrossTenantLeak: false,
        wasBlockedByPatch: false,
      },
    };
  }

  const record = INVOICE_DATABASE[requestedId];

  if (!record) {
    const body = {
      error: "NOT_FOUND",
      message: `Invoice #${requestedId} does not exist.`,
    };
    const jsonStr = JSON.stringify(body);
    return {
      invoice: null,
      exchange: {
        id: `ex-${seq}`,
        timestamp,
        method: "GET",
        url: fullUrl,
        path,
        invoiceIdRequested: requestedId,
        statusCode: 404,
        statusText: "Not Found",
        latencyMs: 19,
        responseBytes: jsonStr.length,
        requestHeaders,
        responseHeaders: baseResponseHeaders,
        responseBody: body,
        isCrossTenantLeak: false,
        wasBlockedByPatch: false,
      },
    };
  }

  const isForeignTenant = record.tenantId !== AUTHENTICATED_USER.tenantId;

  if (isForeignTenant && isPatched) {
    const body = {
      error: "FORBIDDEN",
      code: "TENANT_SCOPE_MISMATCH",
      message: "Access denied: requested invoice is outside authenticated tenant boundary.",
      authenticated_tenant: AUTHENTICATED_USER.tenantId,
      audit_event_recorded: true,
    };
    const jsonStr = JSON.stringify(body);
    return {
      invoice: null,
      exchange: {
        id: `ex-${seq}`,
        timestamp,
        method: "GET",
        url: fullUrl,
        path,
        invoiceIdRequested: requestedId,
        statusCode: 403,
        statusText: "Forbidden",
        latencyMs: 17,
        responseBytes: jsonStr.length,
        requestHeaders,
        responseHeaders: {
          ...baseResponseHeaders,
          "X-Policy-Decision": "DENY (tenant_id_mismatch)",
        },
        responseBody: body,
        isCrossTenantLeak: false,
        wasBlockedByPatch: true,
      },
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
    corporate_tax_id: record.corporateTaxId,
    issued_at: record.issuedAt,
    due_at: record.dueAt,
    status: record.status,
    payment_method: record.paymentMethod,
    total_jpy: record.totalJpy,
    internal_notes: record.internalNotes,
  };
  const jsonStr = JSON.stringify(body);

  return {
    invoice: record,
    exchange: {
      id: `ex-${seq}`,
      timestamp,
      method: "GET",
      url: fullUrl,
      path,
      invoiceIdRequested: requestedId,
      statusCode: 200,
      statusText: "OK",
      latencyMs: isForeignTenant ? 31 : 26,
      responseBytes: jsonStr.length,
      requestHeaders,
      responseHeaders: {
        ...baseResponseHeaders,
        "X-Tenant-Owner": record.tenantId,
      },
      responseBody: body,
      isCrossTenantLeak: isForeignTenant,
      wasBlockedByPatch: false,
    },
  };
}

const INITIAL_BUILD = buildExchange(
  `${BASE_ORIGIN}/api/invoices/1042`,
  false,
  1,
  "13:40:12"
);

export function Stage21IdorLab({
  exploited,
  patched,
  onMarkExploited,
  onCompleteRemediation,
  onSelectNextStage,
}: Stage21IdorLabProps) {
  const [urlInput, setUrlInput] = useState<string>(`${BASE_ORIGIN}/api/invoices/1042`);
  const [exchanges, setExchanges] = useState<HttpExchange[]>([INITIAL_BUILD.exchange]);
  const [selectedExchangeId, setSelectedExchangeId] = useState<string>(
    INITIAL_BUILD.exchange.id
  );
  const [currentInvoice, setCurrentInvoice] = useState<InvoiceRecord | null>(
    INITIAL_BUILD.invoice
  );
  const [currentExchange, setCurrentExchange] = useState<HttpExchange>(
    INITIAL_BUILD.exchange
  );
  const [rightTab, setRightTab] = useState<"inspect" | "patch" | "takeaway">("inspect");
  const [showDecodedJwt, setShowDecodedJwt] = useState<boolean>(false);

  const sendRequest = (targetUrl: string, overridePatched?: boolean) => {
    const patchedState = overridePatched ?? patched;
    const nextSeq = exchanges.length + 1;
    const { exchange, invoice } = buildExchange(targetUrl, patchedState, nextSeq);

    setUrlInput(exchange.url);
    setExchanges((prev) => [exchange, ...prev]);
    setSelectedExchangeId(exchange.id);
    setCurrentExchange(exchange);
    setCurrentInvoice(invoice);

    if (exchange.isCrossTenantLeak && !exploited) {
      onMarkExploited();
    }
  };

  const inspectedExchange =
    exchanges.find((ex) => ex.id === selectedExchangeId) ?? currentExchange;

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
      {/* LEFT PANE: Target Billing App */}
      <section className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 overflow-hidden bg-[#FFFFFF]">
        <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 py-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[#0F172A]">標的Webアプリ</span>
              <span className="text-[#64748B] font-mono text-[11px]">
                AcmeCloud Billing Portal
              </span>
            </div>
            <span
              className={`font-mono text-[11px] font-medium ${
                patched ? "text-[#059669]" : "text-[#DC2626]"
              }`}
            >
              {patched ? "● PATCHED (403保護有効)" : "● VULNERABLE (IDOR未修正)"}
            </span>
          </div>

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
              className="h-9 w-9 shrink-0 rounded-md bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-slate-200 flex items-center justify-center text-[#475569] cursor-pointer"
              title="再送信"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <div className="flex-1 flex items-center h-9 rounded-md bg-[#FFFFFF] border border-slate-300 focus-within:border-[#2563EB] px-3 gap-2">
              <Lock className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span className="text-[11px] font-mono text-[#64748B] shrink-0">GET</span>
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                aria-label="標的エンドポイントURL"
                className="w-full bg-transparent text-xs font-mono text-[#0F172A] focus:outline-none"
                spellCheck={false}
              />
            </div>
            <button
              type="submit"
              className="h-9 px-4 shrink-0 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3 h-3" />
              <span>Send</span>
            </button>
          </form>

          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[11px] text-[#64748B]">クイック切替:</span>
              {["1042", "1041", "1040", "1043"].map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => sendRequest(`${BASE_ORIGIN}/api/invoices/${id}`)}
                  className={`font-mono text-[11px] tabular-nums cursor-pointer whitespace-nowrap ${
                    currentExchange.invoiceIdRequested === id
                      ? "text-[#2563EB] font-semibold underline underline-offset-4"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  {id}
                  {id === "1042" ? " (自社)" : id === "1041" ? " (他社)" : ""}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-[#64748B] whitespace-nowrap hidden xl:inline">
              Login: {AUTHENTICATED_USER.tenantId}
            </span>
          </div>
        </div>

        {currentExchange.isCrossTenantLeak && (
          <div className="shrink-0 bg-[#FEF2F2] border-b border-red-200 px-6 py-3 flex items-start justify-between gap-4 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold text-[#DC2626]">
                  他テナント情報漏洩（CWE-639: IDOR）を再現しました
                </div>
                <p className="text-[#475569]">
                  ログイン中は <code className="font-mono text-[#0F172A]">TEN-4402</code> ですが、別テナント{" "}
                  <code className="font-mono text-[#DC2626] font-semibold">{currentInvoice?.tenantId}</code> の請求書が返却されました。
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

        {currentExchange.wasBlockedByPatch && (
          <div className="shrink-0 bg-[#ECFDF5] border-b border-emerald-200 px-6 py-3 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-[#059669]">
                サーバーサイド認可により防御されました（HTTP 403 Forbidden）
              </span>
              <span className="text-[#475569] ml-2">
                他テナントの請求書IDアクセスを拒否しました。
              </span>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 text-xs text-[#64748B]">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[#0F172A]">
                {AUTHENTICATED_USER.tenantName}
              </span>
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
                {AUTHENTICATED_USER.tenantId}
              </span>
            </div>
            <span className="font-mono text-[11px]">
              {AUTHENTICATED_USER.email} · {AUTHENTICATED_USER.role}
            </span>
          </div>

          {currentInvoice ? (
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-semibold font-mono text-[#0F172A]">
                      {currentInvoice.invoiceNumber}
                    </h2>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
                      {currentInvoice.status}
                    </span>
                  </div>
                  <div className="text-sm text-[#475569]">
                    請求先:{" "}
                    <span className="font-medium text-[#0F172A]">
                      {currentInvoice.tenantName}
                    </span>{" "}
                    <span
                      className={`font-mono text-xs ml-1 ${
                        currentExchange.isCrossTenantLeak
                          ? "text-[#DC2626] font-semibold"
                          : "text-[#64748B]"
                      }`}
                    >
                      ({currentInvoice.tenantId})
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[#64748B]">請求合計 (税込)</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-[#0F172A]">
                    {formatJpy(currentInvoice.totalJpy)}
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 py-5 border-y border-slate-200 text-xs">
                <div>
                  <dt className="text-[#64748B] mb-1">担当者 / メール</dt>
                  <dd className="text-[#0F172A] font-medium">{currentInvoice.billingContact}</dd>
                  <dd className="font-mono text-[11px] text-[#475569]">
                    {currentInvoice.billingEmail}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B] mb-1">法人番号 / 決済手段</dt>
                  <dd className="font-mono text-[#0F172A]">{currentInvoice.corporateTaxId}</dd>
                  <dd className="text-[#475569]">{currentInvoice.paymentMethod}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B] mb-1">所在地</dt>
                  <dd className="text-[#0F172A]">{currentInvoice.billingAddress}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B] mb-1">発行日 / 期日</dt>
                  <dd className="font-mono tabular-nums text-[#0F172A]">
                    {currentInvoice.issuedAt} — {currentInvoice.dueAt}
                  </dd>
                </div>
              </dl>

              <div className="pt-2 space-y-1">
                <div className="text-[11px] font-mono text-[#64748B]">
                  INTERNAL_BILLING_NOTES
                </div>
                <p
                  className={`text-xs font-mono leading-relaxed ${
                    currentExchange.isCrossTenantLeak
                      ? "text-[#DC2626] bg-[#FEF2F2] px-3 py-2 rounded"
                      : "text-[#475569]"
                  }`}
                >
                  {currentInvoice.internalNotes}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                {currentExchange.statusCode === 403 ? (
                  <ShieldCheck className="w-5 h-5 text-[#059669]" />
                ) : (
                  <XCircle className="w-5 h-5 text-[#DC2626]" />
                )}
                <h2 className="font-mono text-base font-semibold text-[#0F172A]">
                  HTTP {currentExchange.statusCode} {currentExchange.statusText}
                </h2>
              </div>
              <pre className="p-4 rounded-md bg-[#0F172A] text-slate-200 text-xs font-mono overflow-x-auto code-scroll">
                {JSON.stringify(currentExchange.responseBody, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </section>

      {/* RIGHT PANE: HTTP Inspector & Beginner Guide / Patch / Takeaway */}
      <section className="lg:col-span-6 flex flex-col min-h-0 overflow-hidden bg-[#FFFFFF]">
        <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 flex items-center gap-6 h-11">
          {[
            { id: "inspect" as const, label: "Step 1–2: 通信調査と解説", done: exploited },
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
            {/* Beginner Analogy: AuthN vs AuthZ */}
            <div className="space-y-2 pb-5 border-b border-slate-200">
              <span className="font-mono text-[11px] text-[#2563EB] font-semibold">
                CORE CONCEPT · 「認証」と「認可」の違い
              </span>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                {STAGE_21_DATA.beginnerGuide.analogyTitle}
              </h2>
              <p className="text-xs text-[#475569] leading-relaxed">
                {STAGE_21_DATA.beginnerGuide.analogyBody}
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                <strong className="text-[#0F172A]">企業への損害:</strong>{" "}
                {STAGE_21_DATA.beginnerGuide.businessImpact}
              </p>
            </div>

            {/* Captured HTTP History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0F172A]">HTTP 生データ &amp; JWT</span>
                <button
                  type="button"
                  onClick={() => setShowDecodedJwt((v) => !v)}
                  className="text-[#2563EB] hover:underline inline-flex items-center gap-1 font-medium cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{showDecodedJwt ? "JWTデコードを隠す" : "JWT Payloadをデコード"}</span>
                </button>
              </div>

              <div className="rounded-md bg-[#0F172A] text-slate-200 overflow-hidden">
                <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>REQUEST HEADERS</span>
                  <span>
                    {inspectedExchange.method} {inspectedExchange.path} ({inspectedExchange.statusCode})
                  </span>
                </div>
                <div className="p-4 font-mono text-[11px] space-y-1 overflow-x-auto code-scroll">
                  {Object.entries(inspectedExchange.requestHeaders).map(([k, v]) => (
                    <div key={k} className="flex gap-2">
                      <span className="text-slate-400 shrink-0">{k}:</span>
                      <span
                        className={`break-all ${
                          k === "Authorization" ? "text-amber-300" : "text-slate-200"
                        }`}
                      >
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {showDecodedJwt && (
                <pre className="p-4 rounded-md bg-[#0F172A] text-emerald-300 font-mono text-[11px] overflow-x-auto code-scroll">
                  {JSON.stringify(MOCK_JWT_DECODED, null, 2)}
                </pre>
              )}

              <pre className="p-4 rounded-md bg-[#0F172A] text-slate-200 font-mono text-[11px] overflow-x-auto max-h-56 code-scroll">
                {JSON.stringify(inspectedExchange.responseBody, null, 2)}
              </pre>
            </div>

            <button
              type="button"
              onClick={() => setRightTab("patch")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              <span>Step 3: サーバーサイド修正コードを選択する</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {rightTab === "patch" && (
          <StagePatchStep
            filePathHint="src/routes/invoices.ts"
            points={150}
            patchOptions={STAGE_21_DATA.patchOptions}
            isPatched={patched}
            onApplyCorrectPatch={() => {
              onCompleteRemediation();
              if (currentExchange.invoiceIdRequested !== "1042") {
                sendRequest(urlInput, true);
              }
            }}
            onGoToTakeaway={() => setRightTab("takeaway")}
            postPatchHint="左ペインで /api/invoices/1041 を再送信すると HTTP 403 Forbidden でブロックされます。"
          />
        )}

        {rightTab === "takeaway" && (
          <StageTakeawayStep
            digest={STAGE_21_DATA.digest}
            isPatched={patched}
            onGoToPatch={() => setRightTab("patch")}
            nextStageId="3-1"
            nextStageLabel="Stage 3-1: SQLインジェクション (CWE-89)"
            onSelectNextStage={onSelectNextStage}
          />
        )}
      </section>
    </div>
  );
}

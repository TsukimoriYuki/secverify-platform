"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Download,
  Search,
  Clock,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  FileCode2,
  Share2,
  FileSpreadsheet,
  FileText,
  ExternalLink,
  XCircle,
} from "lucide-react";
import { copyText } from "@/lib/clipboard";
import { buildClaudeMd, buildCombinedMdc, downloadTextFile } from "@/lib/ruleFiles";
import {
  CHALLENGE_ANSWERS,
  INCIDENT_META,
  NGINX_ACCESS_LOGS,
  PCAP_PACKETS,
  Q3_CONTAINMENT_OPTIONS,
  Q3_DATA_TYPE_OPTIONS,
  buildCsirtReportMarkdown,
  buildMockPcapBlob,
  type PcapEvidence,
} from "@/data/challengeData";
import { LEARNER_PROFILE } from "@/data/profileData";
import {
  ChallengeAnswersState,
  CursorRuleSnippet,
  CwePortfolioEntry,
  NginxLogEntry,
  PacketRecord,
} from "@/types/platform";
import {
  buildXIntentUrl,
  shareTargetForPortfolioEntry,
} from "@/lib/share";

interface ChallengePortfolioViewProps {
  isActive: boolean;
  totalScore: number;
  maxScore: number;
  answersState: ChallengeAnswersState;
  cweEntries: CwePortfolioEntry[];
  cursorRules: CursorRuleSnippet[];
  onSolveQuestion: (question: "q1" | "q2" | "q3", elapsedFormatted: string) => void;
  onAttemptQuestion: (question: "q1" | "q2" | "q3") => void;
  onResetDemo: () => void;
}

function formatElapsed(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

function formatBytes(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function ChallengePortfolioView({
  isActive,
  totalScore,
  maxScore,
  answersState,
  cweEntries,
  cursorRules,
  onSolveQuestion,
  onAttemptQuestion,
  onResetDemo,
}: ChallengePortfolioViewProps) {
  const [subTab, setSubTab] = useState<"incident" | "portfolio">("incident");

  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(true);
  const allSolved = answersState.q1Solved && answersState.q2Solved && answersState.q3Solved;

  useEffect(() => {
    if (!timerRunning || allSolved || !isActive || subTab !== "incident") return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, allSolved, isActive, subTab]);

  // 実際にダウンロードされる PCAP のサイズと SHA-256 をその場で計算して表示する
  const [pcapEvidence, setPcapEvidence] = useState<PcapEvidence | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const buf = await buildMockPcapBlob().arrayBuffer();
        const digest = await crypto.subtle.digest("SHA-256", buf);
        const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
        if (!cancelled) setPcapEvidence({ bytes: buf.byteLength, sha256: hex });
      } catch {
        // crypto.subtle が使えない環境（非HTTPSなど）ではハッシュ表示を省略
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const [evidenceTab, setEvidenceTab] = useState<"nginx" | "pcap">("nginx");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "2xx" | "3xx" | "4xx" | "5xx">("ALL");
  const [methodFilter, setMethodFilter] = useState<"ALL" | "GET" | "POST" | "HEAD" | "PUT">("ALL");
  const [selectedLog, setSelectedLog] = useState<NginxLogEntry | null>(null);
  const [selectedPacket, setSelectedPacket] = useState<PacketRecord | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  const [q1Input, setQ1Input] = useState<string>("");
  const [q2Input, setQ2Input] = useState<string>("");
  const [q3DataType, setQ3DataType] = useState<string>("");
  const [q3Containment, setQ3Containment] = useState<string>("");

  const [q1Feedback, setQ1Feedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [q2Feedback, setQ2Feedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [q3Feedback, setQ3Feedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [expandedCweId, setExpandedCweId] = useState<string | null>(null);
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>(
    cursorRules[0]?.id ?? null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null);

  const effectiveQ1Input = answersState.q1Solved ? CHALLENGE_ANSWERS.q1Ip : q1Input;
  const effectiveQ2Input = answersState.q2Solved
    ? CHALLENGE_ANSWERS.q2Endpoints[0]
    : q2Input;
  const effectiveQ3DataType = answersState.q3Solved
    ? CHALLENGE_ANSWERS.q3DataType
    : q3DataType;
  const effectiveQ3Containment = answersState.q3Solved
    ? CHALLENGE_ANSWERS.q3Containment
    : q3Containment;

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return NGINX_ACCESS_LOGS.filter((log) => {
      if (statusFilter !== "ALL") {
        if (!String(log.status).startsWith(statusFilter[0])) return false;
      }
      if (methodFilter !== "ALL" && log.method !== methodFilter) return false;
      if (q) {
        const haystack =
          `${log.clientIp} ${log.uri} ${log.status} ${log.method} ${log.userAgent} ${log.bytesSent}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [searchQuery, statusFilter, methodFilter]);

  const filteredPackets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PCAP_PACKETS;
    return PCAP_PACKETS.filter((pkt) => {
      const haystack =
        `${pkt.source} ${pkt.destination} ${pkt.protocol} ${pkt.info} ${pkt.payloadPreview}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery]);

  const solvedCount =
    Number(answersState.q1Solved) +
    Number(answersState.q2Solved) +
    Number(answersState.q3Solved);

  const csirtReportMd = useMemo(
    () => buildCsirtReportMarkdown(formatElapsed(elapsedSec), pcapEvidence),
    [elapsedSec, pcapEvidence]
  );

  const ruleSources = useMemo(
    () =>
      cursorRules.map((r) => ({
        slug: r.cweCode.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        title: r.title,
        cweCode: r.cweCode,
        markdown: r.ruleMarkdown,
      })),
    [cursorRules]
  );
  const combinedCursorRulesMarkdown = useMemo(() => buildClaudeMd(ruleSources), [ruleSources]);

  const triggerDownload = (filename: string, content: BlobPart, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPcap = () => {
    const blob = buildMockPcapBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = INCIDENT_META.pcapFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDownloadFeedback(`${INCIDENT_META.pcapFilename} をダウンロードしました`);
    window.setTimeout(() => setDownloadFeedback(null), 3500);
  };

  const handleDownloadCursorRules = () => {
    downloadTextFile("secverify-security.mdc", buildCombinedMdc(ruleSources));
    setCopiedId("downloaded-rules");
    window.setTimeout(() => setCopiedId(null), 3000);
  };

  const handleVerifyQ1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (answersState.q1Solved) return;
    onAttemptQuestion("q1");
    if (q1Input.trim() === CHALLENGE_ANSWERS.q1Ip) {
      onSolveQuestion("q1", formatElapsed(elapsedSec));
      setQ1Feedback({
        ok: true,
        msg: `正解: ${CHALLENGE_ANSWERS.q1Ip} が偵察スキャンと大容量データ持ち出しの攻撃元です (+120 pts)。`,
      });
    } else {
      setQ1Feedback({
        ok: false,
        msg: "不一致: 404/403 連続プローブ直後に数MBの HTTP 200 レスポンスを受信したクライアントIPを特定してください。",
      });
    }
  };

  const handleVerifyQ2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (answersState.q2Solved) return;
    onAttemptQuestion("q2");
    const normalized = q2Input.trim().replace(/^https?:\/\/[^/]+/i, "").replace(/\/+$/, "");
    const basePath = normalized.split("?")[0];
    if (
      CHALLENGE_ANSWERS.q2Endpoints.includes(normalized) ||
      basePath === "/internal/v2/export/customer-pii"
    ) {
      onSolveQuestion("q2", formatElapsed(elapsedSec));
      setQ2Feedback({
        ok: true,
        msg: "正解: /internal/v2/export/customer-pii への不正アクセス（4,829,104 bytes）を確認しました (+150 pts)。",
      });
    } else {
      setQ2Feedback({
        ok: false,
        msg: "不一致: 攻撃元IPが HTTP 200 で大容量データを取得した /internal/ 配下のエンドポイントURIを入力してください。",
      });
    }
  };

  const handleVerifyQ3 = (e: React.FormEvent) => {
    e.preventDefault();
    if (answersState.q3Solved) return;
    if (!q3DataType || !q3Containment) {
      setQ3Feedback({
        ok: false,
        msg: "流出データの分類と初動封じ込めアクションの両方を選択してください。",
      });
      return;
    }
    onAttemptQuestion("q3");
    if (
      q3DataType === CHALLENGE_ANSWERS.q3DataType &&
      q3Containment === CHALLENGE_ANSWERS.q3Containment
    ) {
      onSolveQuestion("q3", formatElapsed(elapsedSec));
      setQ3Feedback({
        ok: true,
        msg: "正解: パケット #12 の CSV の中身と、X-Forwarded-For 偽装という侵入経路に合った初動対応です (+180 pts)。",
      });
    } else {
      setQ3Feedback({
        ok: false,
        msg: "再確認が必要: Packet Summary タブのフレーム #9〜#12 のレスポンス内容とバイパス要因を確認してください。",
      });
    }
  };

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyText(text);
    setCopyFailedId(ok ? null : id);
    setCopiedId(ok ? id : null);
    window.setTimeout(() => {
      setCopiedId(null);
      setCopyFailedId(null);
    }, 2500);
  };

  const handleExportJson = () => {
    const payload = {
      schema: "secverify.cwe_portfolio.v4",
      exported_at: new Date().toISOString(),
      note: "自己申告の学習記録です（このブラウザの localStorage から出力）。第三者による認定・本人確認は含みません。",
      cumulative_score: totalScore,
      max_score: maxScore,
      verified_cwe_entries: cweEntries,
      saved_cursor_rules: cursorRules,
    };
    triggerDownload(
      `secverify-portfolio-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      "application/json"
    );
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-48px)] bg-[#FFFFFF]">
      {/* Sub-Navigation Bar */}
      <div className="shrink-0 bg-[#F8FAFC] border-b border-slate-200 px-6 flex flex-wrap items-center justify-between gap-3 h-11">
        <div className="flex items-center gap-6 h-full">
          <button
            type="button"
            onClick={() => setSubTab("incident")}
            className={`relative h-full flex items-center gap-2 text-xs transition-colors cursor-pointer ${
              subTab === "incident"
                ? "text-[#0F172A] font-semibold"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <span>インシデント調査 ({INCIDENT_META.id})</span>
            <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
              {solvedCount}/3
            </span>
            {subTab === "incident" && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab("portfolio")}
            className={`relative h-full flex items-center gap-2 text-xs transition-colors cursor-pointer ${
              subTab === "portfolio"
                ? "text-[#0F172A] font-semibold"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <span>習得CWEカルテ &amp; AIルール</span>
            <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
              {cweEntries.length} CWE · {cursorRules.length} Rules
            </span>
            {subTab === "portfolio" && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <button
            type="button"
            onClick={onResetDemo}
            className="text-[11px] text-[#64748B] hover:text-[#DC2626] transition-colors cursor-pointer"
          >
            進捗をリセット
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: INCIDENT INVESTIGATION + AUTO-GENERATED CSIRT REPORT */}
      {subTab === "incident" ? (
        <div className="flex-1 flex flex-col lg:h-[calc(100vh-92px)] lg:overflow-hidden">
          <div className="shrink-0 bg-[#FFFFFF] border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <span className="font-mono font-semibold text-[#0F172A]">
                {INCIDENT_META.id}
              </span>
              <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FEF2F2] text-[#DC2626]">
                HIGH
              </span>
              <span className="font-mono text-[11px] text-[#475569]">
                MITRE {INCIDENT_META.mitreAttack}
              </span>
              <span className="text-[#475569] truncate max-w-lg">
                {INCIDENT_META.title}
              </span>
            </div>

            <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
              <div className="flex items-center gap-1.5 text-[#475569]">
                <Clock className="w-3.5 h-3.5 text-[#64748B]" strokeWidth={1.75} />
                <span className="text-[#0F172A]">{formatElapsed(elapsedSec)}</span>
                <button
                  type="button"
                  onClick={() => setTimerRunning((v) => !v)}
                  className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  title={timerRunning ? "一時停止" : "再開"}
                >
                  {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                </button>
              </div>
              <span className="text-slate-300">|</span>
              <span className="text-[#0F172A] font-semibold">
                {totalScore.toLocaleString()} <span className="text-[#64748B] font-normal">/ {maxScore.toLocaleString()} pts</span>
              </span>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
            {/* LEFT PANE: Evidence Artifact + Dark #0F172A Log/PCAP Analyzer */}
            <section className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 min-h-0 overflow-hidden bg-[#FFFFFF]">
              <div className="shrink-0 px-6 py-3 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs space-y-0.5">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {INCIDENT_META.pcapFilename}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {pcapEvidence
                        ? `抜粋 ${pcapEvidence.bytes} bytes · SHA-256 ${pcapEvidence.sha256.slice(0, 16)}…`
                        : INCIDENT_META.seedId}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    Wireshark / tshark 解析用PCAP（対象ホスト: {INCIDENT_META.affectedHost}）
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  {downloadFeedback && (
                    <span className="text-[11px] font-mono text-[#059669]">
                      {downloadFeedback}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadPcap}
                    className="h-8 px-3 rounded-md bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-slate-300 text-xs font-medium text-[#0F172A] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={1.75} />
                    <span>PCAPダウンロード</span>
                  </button>
                </div>
              </div>

              <div className="shrink-0 px-6 py-3 bg-[#FFFFFF] border-b border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setEvidenceTab("nginx")}
                      className={`pb-1 font-medium transition-colors cursor-pointer ${
                        evidenceTab === "nginx"
                          ? "text-[#2563EB] border-b-2 border-[#2563EB]"
                          : "text-[#64748B] hover:text-[#0F172A]"
                      }`}
                    >
                      Nginx Access Logs ({NGINX_ACCESS_LOGS.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setEvidenceTab("pcap")}
                      className={`pb-1 font-medium transition-colors cursor-pointer ${
                        evidenceTab === "pcap"
                          ? "text-[#2563EB] border-b-2 border-[#2563EB]"
                          : "text-[#64748B] hover:text-[#0F172A]"
                      }`}
                    >
                      Packet Summary / PCAP ({PCAP_PACKETS.length})
                    </button>
                  </div>
                  <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                    {evidenceTab === "nginx"
                      ? `${filteredLogs.length} / ${NGINX_ACCESS_LOGS.length} rows`
                      : `${filteredPackets.length} / ${PCAP_PACKETS.length} frames`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[200px] flex items-center h-8 rounded-md bg-[#FFFFFF] border border-slate-300 focus-within:border-[#2563EB] px-2.5 gap-2">
                    <Search className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="IP・URI・User-Agent で検索（例: 203.0.113, POST）"
                      className="w-full bg-transparent text-xs font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                      spellCheck={false}
                    />
                  </div>

                  {evidenceTab === "nginx" && (
                    <>
                      <div className="flex items-center gap-1 text-[11px] font-mono">
                        {(["ALL", "2xx", "3xx", "4xx", "5xx"] as const).map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setStatusFilter(code)}
                            className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                              statusFilter === code
                                ? "bg-[#0F172A] text-white"
                                : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]"
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                      </div>

                      <select
                        aria-label="HTTPメソッドフィルタ"
                        value={methodFilter}
                        onChange={(e) =>
                          setMethodFilter(
                            e.target.value as "ALL" | "GET" | "POST" | "HEAD" | "PUT"
                          )
                        }
                        className="h-8 px-2 rounded-md bg-[#FFFFFF] border border-slate-300 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                      >
                        <option value="ALL">ALL</option>
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="HEAD">HEAD</option>
                        <option value="PUT">PUT</option>
                      </select>
                    </>
                  )}

                  {(searchQuery || statusFilter !== "ALL" || methodFilter !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setStatusFilter("ALL");
                        setMethodFilter("ALL");
                      }}
                      className="h-8 px-2.5 text-xs text-[#475569] hover:text-[#0F172A] flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>クリア</span>
                    </button>
                  )}
                </div>
              </div>

              {/* DARK #0F172A LOG & PACKET TABLE */}
              <div className="flex-1 overflow-auto min-h-[260px] bg-[#0F172A] text-slate-200 code-scroll">
                {evidenceTab === "nginx" ? (
                  <table className="w-full text-left text-[11px] font-mono tabular-nums border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-900 border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 px-3 font-medium w-9">#</th>
                        <th className="py-2 px-2 font-medium whitespace-nowrap">TIME</th>
                        <th className="py-2 px-2 font-medium whitespace-nowrap">送信元IP</th>
                        <th className="py-2 px-2 font-medium">METHOD</th>
                        <th className="py-2 px-2 font-medium">URI</th>
                        <th className="py-2 px-2 font-medium">STATUS</th>
                        <th className="py-2 px-3 font-medium text-right whitespace-nowrap">
                          BYTES
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {filteredLogs.map((log) => {
                        const isSelected = selectedLog?.id === log.id;
                        const statusColor =
                          log.status >= 500
                            ? "text-rose-400"
                            : log.status >= 400
                            ? "text-amber-300"
                            : log.status >= 300
                            ? "text-slate-400"
                            : "text-emerald-400";
                        return (
                          <tr
                            key={log.id}
                            onClick={() => setSelectedLog(log)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? "bg-[#2563EB]/25" : "hover:bg-slate-800/60"
                            }`}
                          >
                            <td className="py-1.5 px-3 text-slate-500">{log.id}</td>
                            <td className="py-1.5 px-2 text-slate-400 whitespace-nowrap">
                              {log.timestamp.slice(12, 20)}
                            </td>
                            <td className="py-1.5 px-2 text-slate-100 whitespace-nowrap">
                              {log.clientIp}
                            </td>
                            <td className="py-1.5 px-2 text-slate-400">{log.method}</td>
                            <td className="py-1.5 px-2 text-slate-200 max-w-[260px] truncate">
                              {log.uri}
                            </td>
                            <td className={`py-1.5 px-2 font-semibold ${statusColor}`}>
                              {log.status}
                            </td>
                            <td
                              className={`py-1.5 px-3 text-right whitespace-nowrap ${
                                log.bytesSent > 1000000
                                  ? "text-rose-400 font-semibold"
                                  : "text-slate-400"
                              }`}
                            >
                              {log.bytesSent.toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-[11px] font-mono tabular-nums border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-900 border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 px-3 font-medium w-10">No.</th>
                        <th className="py-2 px-2 font-medium">Time</th>
                        <th className="py-2 px-2 font-medium">Source</th>
                        <th className="py-2 px-2 font-medium">Destination</th>
                        <th className="py-2 px-2 font-medium">Proto</th>
                        <th className="py-2 px-3 font-medium">Info</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {filteredPackets.map((pkt) => {
                        const isSelected = selectedPacket?.no === pkt.no;
                        return (
                          <tr
                            key={pkt.no}
                            onClick={() => setSelectedPacket(pkt)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? "bg-[#2563EB]/25" : "hover:bg-slate-800/60"
                            }`}
                          >
                            <td className="py-1.5 px-3 text-slate-500">{pkt.no}</td>
                            <td className="py-1.5 px-2 text-slate-400">{pkt.time}</td>
                            <td className="py-1.5 px-2 text-slate-100 whitespace-nowrap">
                              {pkt.source}
                            </td>
                            <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">
                              {pkt.destination}
                            </td>
                            <td className="py-1.5 px-2 text-sky-400">{pkt.protocol}</td>
                            <td className="py-1.5 px-3 text-slate-200 truncate max-w-[300px]">
                              {pkt.info}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="shrink-0 h-36 bg-[#0F172A] border-t border-slate-800 flex flex-col">
                <div className="px-4 py-1.5 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>
                    {evidenceTab === "nginx"
                      ? selectedLog
                        ? `ログ #${selectedLog.id} · ${formatBytes(selectedLog.bytesSent)} · rt=${selectedLog.upstreamTime}s`
                        : "ログ詳細"
                      : selectedPacket
                      ? `パケット #${selectedPacket.no} (${selectedPacket.source}:${selectedPacket.srcPort} -> ${selectedPacket.destination}:${selectedPacket.dstPort})`
                      : "パケット詳細"}
                  </span>
                  <span className="truncate max-w-[260px]">
                    {evidenceTab === "nginx" ? selectedLog?.userAgent : selectedPacket?.protocol}
                  </span>
                </div>
                <pre className="flex-1 overflow-auto p-3 font-mono text-[11px] text-slate-200 whitespace-pre-wrap break-all leading-relaxed code-scroll">
                  {evidenceTab === "nginx"
                    ? selectedLog?.raw ?? "上の一覧から行をクリックすると、生ログがここに表示されます。"
                    : selectedPacket?.payloadPreview ?? "上の一覧からパケットをクリックすると、中身がここに表示されます。"}
                </pre>
              </div>
            </section>

            {/* RIGHT PANE: Incident Report Form + Auto-Generated 5-Section CSIRT Report */}
            <section className="lg:col-span-5 overflow-y-auto bg-[#FFFFFF] px-6 lg:px-8 py-6 space-y-6">
              <div className="pb-5 border-b border-slate-200 space-y-1.5">
                <h2 className="text-sm font-semibold text-[#0F172A]">調査の依頼内容</h2>
                <p className="text-xs text-[#475569] leading-relaxed">
                  {INCIDENT_META.brief}
                </p>
              </div>

              {/* Q1 */}
              <form
                onSubmit={handleVerifyQ1}
                className="pb-6 border-b border-slate-200 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="inc-q1" className="font-semibold text-[#0F172A]">
                    Q1. 攻撃元IPv4アドレス
                  </label>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    +{CHALLENGE_ANSWERS.points.q1} pts
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="inc-q1"
                    type="text"
                    value={effectiveQ1Input}
                    disabled={answersState.q1Solved}
                    onChange={(e) => setQ1Input(e.target.value)}
                    placeholder="例: 203.0.113.10"
                    className="flex-1 h-9 px-3 rounded-md bg-[#FFFFFF] border border-slate-300 focus:border-[#2563EB] focus:outline-none text-xs font-mono text-[#0F172A] disabled:bg-[#F8FAFC]"
                    spellCheck={false}
                  />
                  <button
                    type="submit"
                    disabled={answersState.q1Solved || !effectiveQ1Input.trim()}
                    className={`h-9 px-3.5 rounded-md text-xs font-medium shrink-0 ${
                      answersState.q1Solved
                        ? "bg-[#ECFDF5] text-[#059669] cursor-default"
                        : effectiveQ1Input.trim()
                        ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                        : "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed"
                    }`}
                  >
                    {answersState.q1Solved ? "✓ 検証済" : "判定"}
                  </button>
                </div>
                {(q1Feedback || answersState.q1Solved) && (
                  <p
                    className={`text-xs px-3 py-2 rounded ${
                      answersState.q1Solved || q1Feedback?.ok
                        ? "bg-[#ECFDF5] text-[#059669]"
                        : "bg-[#FEF2F2] text-[#DC2626]"
                    }`}
                  >
                    {q1Feedback?.msg ??
                      `正解: ${CHALLENGE_ANSWERS.q1Ip} を攻撃元IPとして特定済みです (+120 pts)。`}
                  </p>
                )}
              </form>

              {/* Q2 */}
              <form
                onSubmit={handleVerifyQ2}
                className="pb-6 border-b border-slate-200 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="inc-q2" className="font-semibold text-[#0F172A]">
                    Q2. 不正アクセスを受けた内部エンドポイントURI
                  </label>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    +{CHALLENGE_ANSWERS.points.q2} pts
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="inc-q2"
                    type="text"
                    value={effectiveQ2Input}
                    disabled={answersState.q2Solved}
                    onChange={(e) => setQ2Input(e.target.value)}
                    placeholder="例: /api/v2/projects"
                    className="flex-1 h-9 px-3 rounded-md bg-[#FFFFFF] border border-slate-300 focus:border-[#2563EB] focus:outline-none text-xs font-mono text-[#0F172A] disabled:bg-[#F8FAFC]"
                    spellCheck={false}
                  />
                  <button
                    type="submit"
                    disabled={answersState.q2Solved || !effectiveQ2Input.trim()}
                    className={`h-9 px-3.5 rounded-md text-xs font-medium shrink-0 ${
                      answersState.q2Solved
                        ? "bg-[#ECFDF5] text-[#059669] cursor-default"
                        : effectiveQ2Input.trim()
                        ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                        : "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed"
                    }`}
                  >
                    {answersState.q2Solved ? "✓ 検証済" : "判定"}
                  </button>
                </div>
                {(q2Feedback || answersState.q2Solved) && (
                  <p
                    className={`text-xs px-3 py-2 rounded ${
                      answersState.q2Solved || q2Feedback?.ok
                        ? "bg-[#ECFDF5] text-[#059669]"
                        : "bg-[#FEF2F2] text-[#DC2626]"
                    }`}
                  >
                    {q2Feedback?.msg ??
                      "正解: /internal/v2/export/customer-pii を侵害エンドポイントとして検証済です (+150 pts)。"}
                  </p>
                )}
              </form>

              {/* Q3 */}
              <form onSubmit={handleVerifyQ3} className="space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F172A]">
                    Q3. 流出データ種別と初動封じ込め策
                  </span>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    +{CHALLENGE_ANSWERS.points.q3} pts
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-mono text-[#64748B]">
                    3A. 流出データの分類
                  </div>
                  <div className="divide-y divide-slate-200 border-y border-slate-200">
                    {Q3_DATA_TYPE_OPTIONS.map((opt) => (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-2.5 py-2.5 px-1.5 text-xs transition-colors ${
                          answersState.q3Solved
                            ? "cursor-default"
                            : "cursor-pointer hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="inc-q3-data"
                          disabled={answersState.q3Solved}
                          checked={effectiveQ3DataType === opt.id}
                          onChange={() => setQ3DataType(opt.id)}
                          className="mt-0.5 accent-[#2563EB]"
                        />
                        <span className="text-[#0F172A] leading-snug">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-mono text-[#64748B]">
                    3B. 最優先の初動封じ込めアクション
                  </div>
                  <div className="divide-y divide-slate-200 border-y border-slate-200">
                    {Q3_CONTAINMENT_OPTIONS.map((opt) => (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-2.5 py-2.5 px-1.5 text-xs transition-colors ${
                          answersState.q3Solved
                            ? "cursor-default"
                            : "cursor-pointer hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="inc-q3-contain"
                          disabled={answersState.q3Solved}
                          checked={effectiveQ3Containment === opt.id}
                          onChange={() => setQ3Containment(opt.id)}
                          className="mt-0.5 accent-[#2563EB]"
                        />
                        <span className="text-[#0F172A] leading-snug">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={
                      answersState.q3Solved ||
                      !effectiveQ3DataType ||
                      !effectiveQ3Containment
                    }
                    className={`h-9 px-4 rounded-md text-xs font-medium ${
                      answersState.q3Solved
                        ? "bg-[#ECFDF5] text-[#059669] cursor-default"
                        : effectiveQ3DataType && effectiveQ3Containment
                        ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                        : "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed"
                    }`}
                  >
                    {answersState.q3Solved ? "✓ 検証済" : "レポート回答を判定"}
                  </button>
                </div>

                {(q3Feedback || answersState.q3Solved) && (
                  <p
                    className={`text-xs px-3 py-2 rounded ${
                      answersState.q3Solved || q3Feedback?.ok
                        ? "bg-[#ECFDF5] text-[#059669]"
                        : "bg-[#FEF2F2] text-[#DC2626]"
                    }`}
                  >
                    {q3Feedback?.msg ??
                      "正解: 顧客台帳の流出と、推奨される初動対応（遮断＋内部経路と信頼ヘッダの見直し）を特定済みです (+180 pts)。"}
                  </p>
                )}
              </form>

              {/* AUTO-GENERATED 5-SECTION CSIRT INCIDENT REPORT PREVIEW */}
              {solvedCount === 3 && (
                <div className="pt-6 border-t border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#059669]" strokeWidth={2} />
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        CSIRT インシデント報告書（初報ドラフト・自動生成）
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy("csirt-md", csirtReportMd)}
                        className="h-8 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copyFailedId === "csirt-md" ? (
<>
<XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
<span className="text-[#DC2626]">コピーできませんでした</span>
</>
) : copiedId === "csirt-md" ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>コピーしました</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Markdown形式でコピー</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownload(
                            `CSIRT-Report-${INCIDENT_META.id}.md`,
                            csirtReportMd,
                            "text/markdown;charset=utf-8"
                          )
                        }
                        className="h-8 px-2.5 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 text-xs text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>.md保存</span>
                      </button>
                    </div>
                  </div>

                  <pre className="max-h-[28rem] overflow-auto p-4 rounded-md bg-[#F8FAFC] border border-slate-200 text-[11px] text-[#0F172A] whitespace-pre-wrap leading-relaxed code-scroll">
                    {csirtReportMd}
                  </pre>
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* SUB-TAB 2: FLAT CWE PORTFOLIO & .cursorrules DATABASE VIEW */
        <div className="max-w-6xl w-full mx-auto px-6 lg:px-8 py-8 space-y-10">
          {/* Learner Summary Strip (no personal data; local-only record) */}
          <section className="pb-6 border-b border-slate-200 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <h1 className="text-xl font-semibold text-[#0F172A]">マイカルテ</h1>
              <p className="text-xs text-[#475569] leading-relaxed">
                {LEARNER_PROFILE.storageNote}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs">
              <div className="font-mono tabular-nums">
                <div className="text-[11px] text-[#64748B]">累計スコア</div>
                <div className="text-base font-semibold text-[#0F172A]">
                  {totalScore.toLocaleString()}{" "}
                  <span className="text-xs font-normal text-[#64748B]">
                    / {maxScore.toLocaleString()} pts
                  </span>
                </div>
              </div>
              <div className="h-7 w-px bg-slate-200" />
              <button
                type="button"
                onClick={handleExportJson}
                disabled={cweEntries.length === 0}
                className="h-8 px-3 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 text-xs font-medium text-[#0F172A] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#64748B]" />
                <span>学習記録をJSONで保存</span>
              </button>
            </div>
          </section>

          {/* SECTION 1: Flat CWE Portfolio Table */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  習得済み CWE カルテ一覧
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  完了したラボ・PR監査・インシデント調査の検証記録（行クリックで詳細・Xシェアを展開）
                </p>
              </div>
              <span className="font-mono text-xs text-[#64748B] tabular-nums">
                {cweEntries.length} verified records
              </span>
            </div>

            <div className="overflow-x-auto border-y border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-mono text-[#64748B]">
                    <th className="py-2.5 pl-2 pr-1 w-6"></th>
                    <th className="py-2.5 px-2 font-medium whitespace-nowrap">STATUS</th>
                    <th className="py-2.5 px-2 font-medium whitespace-nowrap">CWE / MITRE</th>
                    <th className="py-2.5 px-3 font-medium">演習ID・タイトル</th>
                    <th className="py-2.5 px-2 font-medium whitespace-nowrap">領域</th>
                    <th className="py-2.5 px-2 font-medium whitespace-nowrap">SEED</th>
                    <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                      完了日時
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cweEntries.map((entry) => {
                    const expanded = expandedCweId === entry.id;
                    const shareText = `SecVerify で ${entry.cweCode}（${entry.cweTitle}）の演習 ${entry.exerciseId} を完了しました。 #SecVerify`;
                    const shareTarget = shareTargetForPortfolioEntry(entry.id);
                    return (
                      <React.Fragment key={entry.id}>
                        <tr
                          onClick={() => setExpandedCweId(expanded ? null : entry.id)}
                          className={`cursor-pointer transition-colors ${
                            expanded ? "bg-[#F8FAFC]" : "hover:bg-[#F8FAFC]"
                          }`}
                        >
                          <td className="py-3 pl-2 pr-1 text-[#64748B]">
                            {expanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </td>
                          <td className="py-3 px-2 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#059669] font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                              <span>VERIFIED</span>
                            </span>
                          </td>
                          <td className="py-3 px-2 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                            {entry.cweCode}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-[#64748B] whitespace-nowrap">
                                {entry.exerciseId}
                              </span>
                              <span className="font-medium text-[#0F172A]">
                                {entry.exerciseTitle}
                              </span>
                              {entry.isSessionNew && (
                                <span className="font-mono text-[10px] font-semibold text-[#2563EB]">
                                  NEW
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-2 text-[#475569] whitespace-nowrap">
                            {entry.domain}
                          </td>
                          <td className="py-3 px-2 font-mono text-[11px] text-[#64748B] whitespace-nowrap">
                            {entry.uniqueSeed}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] tabular-nums text-right text-[#64748B] whitespace-nowrap">
                            {entry.completedAt}
                          </td>
                        </tr>

                        {expanded && (
                          <tr className="bg-[#F8FAFC]">
                            <td colSpan={7} className="px-10 py-4 border-t border-slate-200">
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                                <div className="space-y-1">
                                  <div className="text-[11px] font-mono text-[#64748B]">
                                    SUMMARY
                                  </div>
                                  <p className="text-[#475569] leading-relaxed">
                                    {entry.summary}
                                  </p>
                                </div>
                                <div className="space-y-1">
                                  <div className="text-[11px] font-mono text-[#64748B]">
                                    IMPACT SCOPE
                                  </div>
                                  <p className="text-[#475569] leading-relaxed">
                                    {entry.impactScope}
                                  </p>
                                </div>
                                <div className="space-y-1">
                                  <div className="text-[11px] font-mono text-[#64748B]">
                                    VERIFIED REMEDIATION
                                  </div>
                                  <p className="text-[#0F172A] leading-relaxed">
                                    {entry.remediationPattern}
                                  </p>
                                </div>
                              </div>
                              <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-[#64748B]">
                                <span>獲得: +{entry.points} pts</span>
                                <div className="flex items-center gap-3 font-sans text-xs">
                                  <a
                                    href={buildXIntentUrl(shareText, shareTarget ?? undefined)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-[#0F172A] hover:text-[#2563EB] font-medium inline-flex items-center gap-1"
                                  >
                                    <Share2 className="w-3.5 h-3.5" />
                                    <span>Xでシェア</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopy(entry.id, shareText);
                                    }}
                                    className="text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer font-medium"
                                  >
                                    {copyFailedId === entry.id ? (
<>
<XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
<span className="text-[#DC2626]">コピーできませんでした</span>
</>
) : copiedId === entry.id ? (
                                      <>
                                        <Check className="w-3.5 h-3.5 text-[#059669]" />
                                        <span className="text-[#059669]">コピーしました</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" />
                                        <span>コピー</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {cweEntries.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 px-3 text-center text-xs text-[#64748B]">
                        まだ記録はありません。Learn のステージ・PR監査・インシデント調査を完了すると、ここにカルテが追加されます。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* SECTION 2: Saved .cursorrules / CLAUDE.md Snippets + One-Click File Download */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  保存済みの AI コーディング用ルール（.cursor/rules・CLAUDE.md）
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  全ステージ・PR監査から自動蓄積されたAIコーディングツール向けセキュリティ規約を1ファイルで出力可能
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy("all-rules", combinedCursorRulesMarkdown)}
                  className="h-8 px-3 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copyFailedId === "all-rules" ? (
<>
<XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
<span className="text-[#DC2626]">コピーできませんでした</span>
</>
) : copiedId === "all-rules" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#059669]" />
                      <span className="text-[#059669]">CLAUDE.md 用をコピーしました</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#475569]" />
                      <span>CLAUDE.md 用にコピー</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCursorRules}
                  className="h-8 px-3.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId === "downloaded-rules" ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>.mdc を保存しました</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>.cursor/rules 用 .mdc を保存</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile("CLAUDE.md", combinedCursorRulesMarkdown)}
                  className="h-8 px-3 rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#475569]" />
                  <span>CLAUDE.md を保存</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {cursorRules.length === 0 && (
                <p className="py-8 px-3 text-center text-xs text-[#64748B]">
                  ステージを完了すると、その脆弱性を防ぐ AI 向けルールがここに保存されます。
                </p>
              )}
              {cursorRules.map((rule) => {
                const expanded = expandedRuleId === rule.id;
                return (
                  <div key={rule.id} className="bg-[#FFFFFF]">
                    <div
                      onClick={() => setExpandedRuleId(expanded ? null : rule.id)}
                      className="py-3.5 px-2 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {expanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                        )}
                        <FileCode2
                          className="w-4 h-4 text-[#2563EB] shrink-0"
                          strokeWidth={1.75}
                        />
                        <span className="font-mono text-xs font-semibold text-[#0F172A]">
                          {rule.cweCode}
                        </span>
                        <span className="text-xs font-medium text-[#0F172A] truncate">
                          {rule.title}
                        </span>
                        {rule.isSessionNew && (
                          <span className="font-mono text-[10px] font-semibold text-[#059669]">
                            NEW
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 text-xs">
                        <span className="font-mono text-[11px] text-[#64748B] hidden md:inline">
                          {rule.targetStack}
                        </span>
                        <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                          {rule.savedAt}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopy(rule.id, rule.ruleMarkdown);
                          }}
                          className="text-[#2563EB] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copyFailedId === rule.id ? (
<>
<XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
<span className="text-[#DC2626]">コピーできませんでした</span>
</>
) : copiedId === rule.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#059669]" />
                              <span className="text-[#059669]">コピーしました</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>コピー</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="pb-4 px-8">
                        <pre className="p-4 rounded-md bg-[#0F172A] text-slate-200 font-mono text-xs whitespace-pre-wrap leading-relaxed overflow-x-auto code-scroll">
                          {rule.ruleMarkdown}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

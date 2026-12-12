"use client";

import { LessonVideoPlayer } from "@/components/video/LessonVideoPlayer";
import { useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, Eye, EyeOff, Lightbulb, Play, RotateCcw, Send, ShieldAlert, ShieldCheck, Timer, XCircle, Zap } from "lucide-react";
import { requestNavigate } from "@/lib/appNav";
import { ProgressiveHint } from "@/components/common/ProgressiveHint";
import { BURP_HELP } from "@/data/hintData";
import { BURP_SCENARIOS, type BurpProbe, type BurpScenario } from "@/data/miniBurpData";
import {
  formatHeaders,
  formatResponse,
  joinJwt,
  parseHeaders,
  parseJson,
  runHandler,
  splitJwt,
  type BurpMode,
  type HttpRequest,
  type HttpResponse,
} from "@/lib/miniBurpEngine";
import { recordLabAttempt, useLabProgress } from "@/lib/labProgress";
import { CodeEditor } from "@/components/sandbox/CodeEditor";
import type { LabPassInfo } from "@/components/sandbox/PatchSandboxView";

interface Props {
  onPass: (info: LabPassInfo) => void;
  onOpenStudy: (studyId: string) => void;
}

interface Draft {
  method: string;
  path: string;
  headers: string;
  body: string;
}

interface Winning {
  key: string;
  requests: HttpRequest[];
  mode: BurpMode;
  label: string;
}

interface ProbeResult {
  probe: BurpProbe;
  ok: boolean;
  statuses: number[];
}

interface ScenState {
  step: 1 | 2;
  draft: Draft;
  db: Record<string, unknown>;
  responses: HttpResponse[];
  sentCount: number;
  exploited: boolean;
  winning: Winning[];
  code: string;
  hintLevel: number;
  atkHintLevel: number;
  showSolution: boolean;
  running: boolean;
  runError?: { status: string; message: string; line?: number };
  probeResults: ProbeResult[] | null;
  /** 左ペインに表示する、最後に実行したときの DB・応答 */
  view: { db: Record<string, unknown>; responses: HttpResponse[] };
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function initialScen(sc: BurpScenario): ScenState {
  const r = sc.initialRequest;
  return {
    step: 1,
    draft: { method: r.method, path: r.path, headers: formatHeaders(r.headers), body: r.body },
    db: clone(sc.initialState),
    responses: [],
    sentCount: 0,
    exploited: false,
    winning: [],
    code: sc.vulnerableCode,
    hintLevel: 0,
    atkHintLevel: 0,
    showSolution: false,
    running: false,
    probeResults: null,
    view: { db: clone(sc.initialState), responses: [] },
  };
}

const toRequest = (d: Draft): HttpRequest => ({ method: d.method.trim().toUpperCase() || "GET", path: d.path.trim() || "/", headers: parseHeaders(d.headers), body: d.body });

/* ------------------------------- 左ペイン：擬似ターゲットアプリ ------------------------------- */

function TargetApp({ sc, view, patched }: { sc: BurpScenario; view: ScenState["view"]; patched: boolean }) {
  const last = view.responses[view.responses.length - 1];
  const body = last ? (parseJson(last.body) as Record<string, unknown> | undefined) : undefined;
  const chip = patched ? (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
      <ShieldCheck className="w-3.5 h-3.5" />
      パッチ検証中
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
      <AlertTriangle className="w-3.5 h-3.5" />
      防御なし（脆弱）
    </span>
  );

  let content: React.ReactNode;
  if (sc.targetView) {
    const tv = sc.targetView(view);
    const box = tv.tone === "danger" ? "border-rose-300 bg-rose-50" : tv.tone === "ok" ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white";
    content = (
      <div className="space-y-3" data-target-tone={tv.tone}>
        <p className="text-xs text-slate-500">{tv.who}</p>
        <div className={`rounded-md border p-3 text-sm space-y-1 ${box}`}>
          <div className={`font-semibold ${tv.tone === "danger" ? "text-rose-700" : "text-[#0F172A]"}`}>{tv.headline}</div>
          {tv.lines.map((l, i) => (
            <div key={i} className="text-xs text-slate-600 font-mono break-all">{l}</div>
          ))}
        </div>
      </div>
    );
  } else if (sc.id === "idor") {
    const foreign = body && typeof body.tenantId === "string" && body.tenantId !== "t-acme";
    content = (
      <div className="space-y-3">
        <p className="text-xs text-slate-500">ログイン中：alice@acme.example（テナント: t-acme）</p>
        {body && typeof body.id === "number" ? (
          <div className={`rounded-md border p-3 text-sm space-y-1 ${foreign ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-white"}`} data-invoice-view={foreign ? "foreign" : "own"}>
            {foreign && <div className="text-xs font-bold text-rose-700">⚠ 他社（{String(body.tenantId)}）の請求書です</div>}
            <div className="font-semibold text-[#0F172A]">請求書 #{String(body.id)}</div>
            <div className="text-slate-600">宛先：{String(body.customer)}</div>
            <div className="text-slate-600">金額：¥{Number(body.amount).toLocaleString()}</div>
            <div className="text-slate-600">備考：{String(body.note)}</div>
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-slate-300 p-3 text-xs text-slate-500">
            {last ? `取得できませんでした（${last.status}）` : "請求書はまだ取得していません。右でリクエストを送ってください。"}
          </div>
        )}
      </div>
    );
  } else if (sc.id === "jwt") {
    const flag = body && typeof body.flag === "string" ? body.flag : null;
    content = (
      <div className="space-y-3">
        <p className="text-xs text-slate-500">ログイン中：alice（role: user）</p>
        <div className={`rounded-md border p-3 text-sm ${flag ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-white"}`} data-admin-panel={flag ? "open" : "locked"}>
          <div className="font-semibold text-[#0F172A]">{flag ? "🔓 管理パネル（開いてしまった）" : "🔒 管理パネル（admin 専用）"}</div>
          {flag ? <div className="mt-1 font-mono text-xs text-rose-700 break-all">{flag}</div> : <div className="mt-1 text-xs text-slate-500">{last ? `アクセスできません（${last.status}）` : "管理者以外は入れません。"}</div>}
        </div>
      </div>
    );
  } else {
    const users = view.db.users as Record<string, { balance: number }> | undefined;
    const coupons = view.db.coupons as Record<string, { used: boolean }> | undefined;
    const balance = users?.alice?.balance ?? 0;
    const used = coupons?.WELCOME500?.used === true;
    content = (
      <div className="space-y-3">
        <p className="text-xs text-slate-500">ログイン中：alice</p>
        <div className={`rounded-md border p-3 space-y-1 ${balance > 500 ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-white"}`} data-balance={balance}>
          <div className="text-xs text-slate-500">ポイント残高</div>
          <div className="text-2xl font-semibold tabular-nums text-[#0F172A]">{balance.toLocaleString()} pt</div>
          {balance > 500 && <div className="text-xs font-bold text-rose-700">⚠ 1 回限りのクーポン（+500）を {balance / 500} 回適用できています</div>}
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-600">
          クーポン WELCOME500（+500 pt / 1 人 1 回）：<span className="font-semibold">{used ? "使用済み" : "未使用"}</span>
        </div>
      </div>
    );
  }
  return (
    <section className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden" aria-label="擬似ターゲットアプリ">
      <div className="flex items-center justify-between px-3 py-2 bg-white border-b border-slate-200">
        <h3 className="text-xs font-semibold text-[#0F172A]">ターゲットアプリ（擬似）</h3>
        {chip}
      </div>
      <div className="p-3">{content}</div>
    </section>
  );
}

/* ------------------------------- JWT エディタ ------------------------------- */

function JwtEditor({ headersText, onApply }: { headersText: string; onApply: (next: string) => void }) {
  const m = /^(authorization\s*:\s*Bearer\s+)(\S*)$/im.exec(headersText);
  const token = m ? m[2] : "";
  const parts = token ? splitJwt(token) : null;
  const [hdr, setHdr] = useState(parts?.header ?? "");
  const [pay, setPay] = useState(parts?.payload ?? "");
  const [sig, setSig] = useState(parts?.signature ?? "");
  if (!m) return null;
  const load = () => {
    const p = splitJwt(token);
    if (p) {
      setHdr(p.header);
      setPay(p.payload);
      setSig(p.signature);
    }
  };
  const apply = () => {
    const next = joinJwt(hdr, pay, sig.trim());
    onApply(headersText.replace(/^(authorization\s*:\s*Bearer\s+)(\S*)$/im, (_all, pre: string) => pre + next));
  };
  return (
    <div className="rounded-md border border-violet-200 bg-violet-50/50 p-3 space-y-2" aria-label="JWT エディタ">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold text-violet-900">JWT エディタ</div>
        <button type="button" onClick={load} className="text-[11px] text-violet-800 hover:underline cursor-pointer">現在のトークンを読み込む</button>
      </div>
      <label className="block text-[11px] text-slate-600">
        Header
        <textarea value={hdr} onChange={(e) => setHdr(e.target.value)} rows={2} spellCheck={false} className="mt-0.5 w-full rounded border border-slate-300 bg-white p-1.5 font-mono text-[11px]" aria-label="JWT Header" />
      </label>
      <label className="block text-[11px] text-slate-600">
        Payload
        <textarea value={pay} onChange={(e) => setPay(e.target.value)} rows={3} spellCheck={false} className="mt-0.5 w-full rounded border border-slate-300 bg-white p-1.5 font-mono text-[11px]" aria-label="JWT Payload" />
      </label>
      <label className="block text-[11px] text-slate-600">
        Signature（base64url。空欄なら署名なし）
        <input value={sig} onChange={(e) => setSig(e.target.value)} spellCheck={false} className="mt-0.5 w-full rounded border border-slate-300 bg-white p-1.5 font-mono text-[11px]" aria-label="JWT Signature" />
      </label>
      <button type="button" onClick={apply} className="px-2.5 py-1.5 rounded-md bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 cursor-pointer">トークンに反映</button>
    </div>
  );
}

/* ------------------------------- 本体 ------------------------------- */

export function MiniBurpView({ onPass, onOpenStudy, initialIndex = 0 }: Props & { initialIndex?: number }) {
  const progress = useLabProgress();
  const [index, setIndex] = useState(() => (Number.isInteger(initialIndex) && initialIndex >= 0 && initialIndex < BURP_SCENARIOS.length ? initialIndex : 0));
  const [states, setStates] = useState<Record<string, ScenState>>({});
  const sc = BURP_SCENARIOS[index];
  const st = states[sc.id] ?? initialScen(sc);
  const update = (patch: Partial<ScenState> | ((s: ScenState) => Partial<ScenState>)) =>
    setStates((all) => {
      const cur = all[sc.id] ?? initialScen(sc);
      return { ...all, [sc.id]: { ...cur, ...(typeof patch === "function" ? patch(cur) : patch) } };
    });

  const doneCount = BURP_SCENARIOS.filter((s) => progress.burp[s.id]?.passed).length;
  const alreadyPassed = progress.burp[sc.id]?.passed === true;

  const send = async (count: number, mode: BurpMode) => {
    if (st.running) return;
    update({ running: true, runError: undefined });
    const req = toRequest(st.draft);
    const requests = Array.from({ length: count }, () => ({ ...req, headers: { ...req.headers } }));
    const res = await runHandler({ handlerCode: sc.vulnerableCode, state: st.db, requests, mode });
    if (res.status !== "done") {
      update({ running: false, runError: { status: res.status, message: res.message ?? "実行エラー", line: res.line } });
      return;
    }
    const hit = sc.isExploit(res.responses, res.state, mode);
    update((cur) => {
      const key = JSON.stringify([requests[0], count, mode]);
      const label = `${count > 1 ? `同時 ${count} 回: ` : ""}${req.method} ${req.path}`;
      const winning = hit && !cur.winning.some((w) => w.key === key) ? [...cur.winning, { key, requests, mode, label }] : cur.winning;
      return {
        running: false,
        db: res.state,
        responses: res.responses,
        sentCount: cur.sentCount + 1,
        exploited: cur.exploited || hit,
        winning,
        view: { db: res.state, responses: res.responses },
      };
    });
  };

  const resetDb = () => update({ db: clone(sc.initialState), responses: [], view: { db: clone(sc.initialState), responses: [] } });

  const runPatchTests = async () => {
    if (st.running) return;
    update({ running: true, runError: undefined, probeResults: null });
    const attackProbes: BurpProbe[] = st.winning.map((w, i) => ({
      id: `mine-${i}`,
      kind: "attack",
      label: `あなたの攻撃：${w.label}`,
      requests: w.requests,
      mode: w.mode,
      verdict: (r, s) => sc.isBlocked(r, s, w.mode),
    }));
    const probes = [...attackProbes, ...sc.probes];
    const results: ProbeResult[] = [];
    let view: ScenState["view"] | null = null;
    for (const p of probes) {
      const res = await runHandler({ handlerCode: st.code, state: clone(sc.initialState), requests: p.requests, mode: p.mode });
      if (res.status !== "done") {
        update({ running: false, runError: { status: res.status, message: res.message ?? "実行エラー", line: res.line }, probeResults: null });
        return;
      }
      if (!view && p.id.startsWith("mine-")) view = { db: res.state, responses: res.responses };
      results.push({ probe: p, ok: p.verdict(res.responses, res.state), statuses: res.responses.map((r) => r.status) });
    }
    const allOk = results.every((r) => r.ok);
    update({ running: false, probeResults: results, ...(view ? { view } : {}) });
    const first = recordLabAttempt("burp", sc.id, allOk);
    if (first) onPass({ kind: "burp", id: sc.id, title: `Mini Burp ${sc.no}. ${sc.title}`, cwe: sc.cwe });
  };

  const attacks = st.probeResults?.filter((r) => r.probe.kind === "attack") ?? [];
  const normals = st.probeResults?.filter((r) => r.probe.kind === "normal") ?? [];
  const allClear = st.probeResults !== null && st.probeResults.every((r) => r.ok);

  return (
    <div className="space-y-5">
      <LessonVideoPlayer videoId="04_http_tampering" variant="collapsible" />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="シナリオ">
        {BURP_SCENARIOS.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            onClick={() => setIndex(i)}
            className={`px-3 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${i === index ? "bg-[#0F172A] text-white border-[#0F172A]" : "bg-white text-[#475569] border-slate-200 hover:border-slate-400"}`}
          >
            {progress.burp[s.id]?.passed && <span className="text-emerald-400 mr-1">✓</span>}
            {s.no}. {s.short}
          </button>
        ))}
        <span className="ml-auto self-center text-xs text-slate-500 font-mono">{doneCount}/{BURP_SCENARIOS.length} クリア</span>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">{sc.cwe}</span>
          <h2 className="text-sm font-semibold text-[#0F172A]">{sc.title}</h2>
          <span data-burp-level={sc.level} className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${sc.level === "入門" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : sc.level === "実戦" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-violet-50 text-violet-700 border-violet-200"}`}>{sc.level}</span>
          {alreadyPassed && <span className="text-[11px] font-semibold text-emerald-700">✓ クリア済み</span>}
        </div>
        <p className="text-sm leading-relaxed text-[#475569]">{sc.briefing}</p>
        <p className="text-xs text-[#0F172A]"><span className="font-semibold">ゴール：</span>{sc.goal}</p>
        {BURP_HELP[sc.id] && <ProgressiveHint hints={BURP_HELP[sc.id]} resetKey={sc.id} />}
        <div className="flex flex-wrap items-center gap-4">
          <ol className="flex items-center gap-2 text-xs" aria-label="進行状況">
            <li className={`px-2 py-0.5 rounded-full border ${st.step === 1 ? "bg-rose-600 text-white border-rose-600" : "bg-white text-slate-500 border-slate-300"}`}>Step 1　攻撃する</li>
            <li className="text-slate-400">→</li>
            <li className={`px-2 py-0.5 rounded-full border ${st.step === 2 ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-slate-500 border-slate-300"}`}>Step 2　直す</li>
          </ol>
          <button type="button" onClick={() => onOpenStudy(sc.relatedModuleId)} className="inline-flex items-center gap-1.5 text-xs text-[#2563EB] hover:underline cursor-pointer">
            <BookOpen className="w-3.5 h-3.5" />
            関連する 30 分授業スライドで復習する
          </button>
          {sc.relatedAuditIds.slice(0, 2).map((aid) => (
            <button key={aid} type="button" onClick={() => requestNavigate({ kind: "audit", id: aid })} className="inline-flex items-center gap-1.5 text-xs text-[#2563EB] hover:underline cursor-pointer">
              <ShieldAlert className="w-3.5 h-3.5" />
              PR 監査 #{aid} で実コードを読む
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-2 text-xs leading-relaxed" data-burp-explain>
          <div className="rounded-md border border-rose-200 bg-rose-50/60 p-2.5"><div className="font-semibold text-rose-800 mb-0.5">💥 何が起きる？</div>{sc.explain.what}</div>
          <div className="rounded-md border border-amber-200 bg-amber-50/60 p-2.5"><div className="font-semibold text-amber-800 mb-0.5">🔍 なんで起きる？</div>{sc.explain.why}</div>
          <div className="rounded-md border border-emerald-200 bg-emerald-50/60 p-2.5"><div className="font-semibold text-emerald-800 mb-0.5">🛡️ どう防ぐ？</div>{sc.explain.how}</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5 items-start" data-step={st.step}>
        <div className="space-y-4 min-w-0">
          <TargetApp sc={sc} view={st.view} patched={st.step === 2} />
          {st.step === 1 && st.exploited && (
            <div role="status" data-exploit="confirmed" className="rounded-lg border-2 border-rose-500 bg-rose-50 p-4 space-y-2">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-600 text-white text-xs font-bold tracking-wide">
                <Zap className="w-3.5 h-3.5" />
                EXPLOIT CONFIRMED
              </div>
              <div className="text-sm font-semibold text-rose-900">{sc.exploitTitle}</div>
              <p className="text-xs leading-relaxed text-rose-900">{sc.exploitWhy}</p>
              <button
                type="button"
                onClick={() => update({ step: 2 })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
              >
                Step 2：パッチを書いて、攻撃を止める →
              </button>
            </div>
          )}
        </div>

        {st.step === 1 ? (
          <div className="space-y-4 min-w-0">
            <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3" aria-label="リクエストの改ざん">
              <div className="text-xs font-semibold text-[#0F172A]">リクエストを改ざんして送る（Intercept）</div>
              <div className="flex gap-2">
                <select
                  aria-label="Method"
                  value={st.draft.method}
                  onChange={(e) => update({ draft: { ...st.draft, method: e.target.value } })}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                >
                  {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <input
                  aria-label="Path"
                  value={st.draft.path}
                  onChange={(e) => update({ draft: { ...st.draft, path: e.target.value } })}
                  spellCheck={false}
                  className="flex-1 min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                />
              </div>
              <label className="block text-[11px] text-slate-600">
                Headers
                <textarea
                  aria-label="Headers"
                  value={st.draft.headers}
                  onChange={(e) => update({ draft: { ...st.draft, headers: e.target.value } })}
                  rows={4}
                  spellCheck={false}
                  wrap="off"
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white p-2 font-mono text-[11px] overflow-x-auto"
                />
              </label>
              <label className="block text-[11px] text-slate-600">
                Body
                <textarea
                  aria-label="Body"
                  value={st.draft.body}
                  onChange={(e) => update({ draft: { ...st.draft, body: e.target.value } })}
                  rows={2}
                  spellCheck={false}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white p-2 font-mono text-[11px]"
                />
              </label>
              {sc.id === "jwt" && <JwtEditor key={`jwt-${st.sentCount}`} headersText={st.draft.headers} onApply={(h) => update({ draft: { ...st.draft, headers: h } })} />}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => send(1, "seq")}
                  disabled={st.running}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sc.race ? "Send x1" : "Send"}
                </button>
                {sc.race && (
                  <button
                    type="button"
                    onClick={() => send(5, "race")}
                    disabled={st.running}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Send x5 (Race)
                  </button>
                )}
                {sc.race && (
                  <button type="button" onClick={resetDb} className="inline-flex items-center gap-1 text-xs text-[#475569] hover:text-[#0F172A] cursor-pointer">
                    <RotateCcw className="w-3.5 h-3.5" />
                    状態をリセット
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => update({ atkHintLevel: Math.min(sc.attackHints.length, st.atkHintLevel + 1) })}
                  disabled={st.atkHintLevel >= sc.attackHints.length}
                  className="ml-auto inline-flex items-center gap-1 text-xs text-[#475569] hover:text-[#0F172A] disabled:opacity-40 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  ヒント
                </button>
              </div>
              {st.atkHintLevel > 0 && (
                <ol className="space-y-1.5 text-xs leading-relaxed text-[#475569]">
                  {sc.attackHints.slice(0, st.atkHintLevel).map((h, i) => (
                    <li key={i} className="rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5">
                      <span className="font-semibold text-amber-800">ヒント {i + 1}：</span>
                      {h}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {st.runError && <RunError e={st.runError} />}

            <section className="rounded-lg border border-slate-200 bg-[#0F172A] overflow-hidden" aria-label="レスポンス">
              <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">レスポンス（生の HTTP）</h3>
                {st.responses.length > 0 && (
                  <span className="font-mono text-[11px] text-slate-400" data-statuses={st.responses.map((r) => r.status).join(",")}>
                    {st.responses.length} 件：{st.responses.map((r) => r.status).join(" ")}
                  </span>
                )}
              </div>
              {st.responses.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">まだ送信していません。</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {st.responses.slice(0, st.responses.length > 1 ? 5 : 1).map((r, i) => (
                    <pre key={i} className="p-3 text-[11px] leading-relaxed text-slate-100 font-mono whitespace-pre-wrap break-all">{st.responses.length > 1 ? `#${i + 1}\n` : ""}{formatResponse(r)}</pre>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-4 min-w-0">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#0F172A]">
                  サーバーのハンドラ（関数名 handle は変えないでください） <span className="font-normal text-slate-500">Tab で 2 スペース</span>
                </div>
                <button type="button" onClick={() => update({ code: sc.vulnerableCode, probeResults: null })} className="inline-flex items-center gap-1 text-xs text-[#475569] hover:text-[#0F172A] cursor-pointer">
                  <RotateCcw className="w-3.5 h-3.5" />
                  元のコードに戻す
                </button>
              </div>
              <CodeEditor value={st.code} onChange={(v) => update({ code: v })} height={340} errorLine={st.runError?.line} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={runPatchTests}
                disabled={st.running}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {st.running ? "再攻撃中…" : "パッチを適用して再攻撃"}
              </button>
              <button
                type="button"
                onClick={() => update({ hintLevel: Math.min(3, st.hintLevel + 1) })}
                disabled={st.hintLevel >= 3}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md border border-slate-300 text-xs text-[#0F172A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                ヒント {Math.min(st.hintLevel + 1, 3)} / 3
              </button>
              <button type="button" onClick={() => update({ showSolution: !st.showSolution })} className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md border border-slate-300 text-xs text-[#0F172A] hover:bg-slate-50 cursor-pointer">
                {st.showSolution ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                模範解答
              </button>
            </div>

            {st.hintLevel > 0 && (
              <ol className="space-y-1.5 text-xs leading-relaxed text-[#475569]">
                {sc.patchHints.slice(0, st.hintLevel).map((h, i) => (
                  <li key={i} className="rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5">
                    <span className="font-semibold text-amber-800">ヒント {i + 1}：</span>
                    {h}
                  </li>
                ))}
              </ol>
            )}
            {st.showSolution && (
              <div className="space-y-2">
                <pre className="overflow-x-auto rounded-md bg-[#0F172A] text-slate-100 text-xs leading-relaxed p-3 font-mono whitespace-pre">{sc.solution}</pre>
                <p className="text-xs leading-relaxed text-[#475569]">{sc.patchExplain}</p>
              </div>
            )}

            {st.runError && <RunError e={st.runError} />}

            {st.probeResults && (
              <div data-burp-clear={allClear ? "true" : "false"} className={`rounded-md border px-3 py-2.5 text-sm font-semibold ${allClear ? "bg-emerald-50 border-emerald-300 text-emerald-800" : "bg-slate-50 border-slate-300 text-[#0F172A]"}`}>
                {allClear ? "クリア！ あなたの攻撃はすべてブロックされ、正常なリクエストは通りました" : `まだ未達：攻撃 ${attacks.filter((r) => r.ok).length}/${attacks.length} ブロック、正常系 ${normals.filter((r) => r.ok).length}/${normals.length} 通過`}
              </div>
            )}

            <ProbeList title="再攻撃（全部 Blocked にする）" tone="red" rows={attacks} total={st.winning.length + sc.probes.filter((p) => p.kind === "attack").length} />
            <ProbeList title="正常なリクエスト（全部 Pass させる）" tone="green" rows={normals} total={sc.probes.filter((p) => p.kind === "normal").length} />
          </div>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        ここで動くのはブラウザ内の擬似サーバー（使い捨て Worker）だけです。実在のサーバーへは一切リクエストを送りません。外部通信は遮断され、500ms を超える処理は強制終了されます。
      </p>
    </div>
  );
}

function RunError({ e }: { e: { status: string; message: string; line?: number } }) {
  return (
    <div role="alert" data-run-status={e.status} className={`rounded-md border px-3 py-2.5 text-xs leading-relaxed ${e.status === "timeout" ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-rose-50 border-rose-300 text-rose-900"}`}>
      <div className="font-semibold inline-flex items-center gap-1.5">
        {e.status === "timeout" ? <Timer className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
        {e.status === "timeout" ? "タイムアウト" : e.status === "syntax-error" ? "構文エラー" : "実行エラー"}
      </div>
      <p className="mt-1">{e.message}</p>
      {e.line && <p className="mt-0.5 font-mono">エディタの {e.line} 行目付近</p>}
    </div>
  );
}

function ProbeList({ title, tone, rows, total }: { title: string; tone: "red" | "green"; rows: ProbeResult[]; total: number }) {
  const red = tone === "red";
  return (
    <section className={`rounded-lg border bg-white overflow-hidden ${red ? "border-rose-200" : "border-emerald-200"}`}>
      <div className={`flex items-center justify-between px-3 py-2 border-b ${red ? "bg-rose-50 border-rose-200" : "bg-emerald-50 border-emerald-200"}`}>
        <h3 className={`text-xs font-semibold ${red ? "text-rose-800" : "text-emerald-800"}`}>{title}</h3>
        <span className={`text-[11px] font-mono ${red ? "text-rose-800" : "text-emerald-800"}`}>{rows.filter((r) => r.ok).length}/{total}</span>
      </div>
      {rows.length === 0 ? (
        <p className="px-3 py-3 text-xs text-slate-400">未実行（上のボタンで実行します）</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => (
            <li key={r.probe.id} className="flex items-start justify-between gap-3 px-3 py-2 text-xs" data-probe-id={r.probe.id} data-result={r.ok ? "ok" : "ng"}>
              <div className="min-w-0">
                <div className="text-[11px] text-[#0F172A] break-words">{r.probe.label}</div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">status: {r.statuses.length > 12 ? `${r.statuses.slice(0, 12).join(",")}…` : r.statuses.join(",")}</div>
              </div>
              <span className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold ${r.ok ? "text-emerald-700" : "text-rose-700"}`}>
                {r.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                {r.ok ? (red ? "Blocked" : "Pass") : red ? "Bypassed" : "Fail"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

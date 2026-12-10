"use client";

import { useRef, useState } from "react";
import { CheckCircle2, XCircle, Play, RotateCcw, Lightbulb, Eye, EyeOff, ShieldAlert, Timer, BookOpen } from "lucide-react";
import { PATCH_PROBLEMS, type PatchProblem, type PatchTest } from "@/data/patchSandboxData";
import { runInSandbox, SANDBOX_TIMEOUT_MS, type SandboxRunResult } from "@/lib/sandboxRunner";
import { recordLabAttempt, useLabProgress } from "@/lib/labProgress";

export interface LabPassInfo {
  kind: "patch" | "burp";
  id: string;
  title: string;
  cwe: string;
}

interface Props {
  onPass: (info: LabPassInfo) => void;
  onOpenStudy: (studyId: string) => void;
}

type Verdict = Record<string, { ok: boolean; detail: string }>;

function CodeEditor({
  value,
  onChange,
  errorLine,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  errorLine?: number;
  disabled?: boolean;
}) {
  const gutterRef = useRef<HTMLDivElement>(null);
  const lines = value.split("\n").length;
  return (
    <div className="flex rounded-md border border-slate-300 overflow-hidden bg-[#0F172A] focus-within:ring-2 focus-within:ring-[#2563EB]/60">
      <div
        ref={gutterRef}
        aria-hidden
        className="select-none overflow-hidden text-right font-mono text-xs leading-5 py-3 pl-2 pr-2 bg-[#0B1220] text-slate-500 shrink-0"
        style={{ height: 360 }}
      >
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className={errorLine === i + 1 ? "bg-rose-600/40 text-rose-200" : ""}>
            {i + 1}
          </div>
        ))}
      </div>
      <textarea
        aria-label="コードエディタ"
        value={value}
        disabled={disabled}
        spellCheck={false}
        wrap="off"
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onKeyDown={(e) => {
          // Tab キーで 2 スペースを入力（フォーカス移動の代わり）。Esc を押すと次の Tab でフォーカスが外れる
          if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            const t = e.currentTarget;
            const s = t.selectionStart;
            const end = t.selectionEnd;
            const next = t.value.slice(0, s) + "  " + t.value.slice(end);
            onChange(next);
            requestAnimationFrame(() => {
              t.selectionStart = t.selectionEnd = s + 2;
            });
          }
        }}
        className="flex-1 min-w-0 resize-none bg-transparent text-slate-100 font-mono text-xs leading-5 p-3 outline-none overflow-auto whitespace-pre"
        style={{ height: 360, tabSize: 2 }}
      />
    </div>
  );
}

function TestRow({ t, v, running }: { t: PatchTest; v?: { ok: boolean; detail: string }; running: boolean }) {
  const red = t.kind === "red";
  let badge: React.ReactNode;
  if (!v) {
    badge = <span className="text-[11px] text-slate-400 font-mono">{running ? "実行中…" : "未実行"}</span>;
  } else if (v.ok) {
    badge = (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {red ? "Blocked" : "Pass"}
      </span>
    );
  } else {
    badge = (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
        <XCircle className="w-3.5 h-3.5" />
        {red ? "Bypassed" : "Fail"}
      </span>
    );
  }
  return (
    <li className="flex items-start justify-between gap-3 px-3 py-2 text-xs" data-test-id={t.id} data-result={v ? (v.ok ? "ok" : "ng") : "none"}>
      <div className="min-w-0">
        <code className="font-mono text-[11px] text-[#0F172A] break-all">{t.label}</code>
        {t.note && <div className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{t.note}</div>}
        {v && !v.ok && <div className="text-[11px] text-slate-500 mt-0.5 font-mono break-all">戻り値: {v.detail}</div>}
      </div>
      <div className="shrink-0 pt-0.5">{badge}</div>
    </li>
  );
}

export function PatchSandboxView({ onPass, onOpenStudy }: Props) {
  const progress = useLabProgress();
  const [index, setIndex] = useState(0);
  const problem: PatchProblem = PATCH_PROBLEMS[index];
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [hints, setHints] = useState<Record<string, number>>({});
  const [showSolution, setShowSolution] = useState(false);
  const [running, setRunning] = useState(false);
  const [runs, setRuns] = useState<Record<string, SandboxRunResult | undefined>>({});

  const code = codes[problem.id] ?? problem.initialCode;
  const run = runs[problem.id];
  const verdict: Verdict = Object.fromEntries((run?.results ?? []).map((r) => [r.id, { ok: r.ok, detail: r.detail }]));
  const reds = problem.tests.filter((t) => t.kind === "red");
  const greens = problem.tests.filter((t) => t.kind === "green");
  const blocked = reds.filter((t) => verdict[t.id]?.ok).length;
  const passed = greens.filter((t) => verdict[t.id]?.ok).length;
  const allClear = run?.status === "done" && blocked === reds.length && passed === greens.length;
  const alreadyPassed = progress.patch[problem.id]?.passed === true;
  const hintLevel = hints[problem.id] ?? 0;

  const runExploits = async () => {
    if (running) return;
    setRunning(true);
    setRuns((r) => ({ ...r, [problem.id]: undefined }));
    const res = await runInSandbox({ userCode: code, fnName: problem.fnName, setup: problem.setup, tests: problem.tests });
    setRuns((r) => ({ ...r, [problem.id]: res }));
    setRunning(false);
    const ok =
      res.status === "done" &&
      reds.every((t) => res.results.find((x) => x.id === t.id)?.ok) &&
      greens.every((t) => res.results.find((x) => x.id === t.id)?.ok);
    const first = recordLabAttempt("patch", problem.id, ok);
    if (first) onPass({ kind: "patch", id: problem.id, title: `Patch Sandbox ${problem.no}. ${problem.title}`, cwe: problem.cwe.split(" ")[0] });
  };

  const doneCount = PATCH_PROBLEMS.filter((p) => progress.patch[p.id]?.passed).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="演習問題">
        {PATCH_PROBLEMS.map((p, i) => {
          const done = progress.patch[p.id]?.passed;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              onClick={() => {
                setIndex(i);
                setShowSolution(false);
              }}
              className={`px-3 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                i === index ? "bg-[#0F172A] text-white border-[#0F172A]" : "bg-white text-[#475569] border-slate-200 hover:border-slate-400"
              }`}
            >
              {done && <span className="text-emerald-400 mr-1">✓</span>}
              {p.no}. {p.title.split("：")[0]}
            </button>
          );
        })}
        <span className="ml-auto self-center text-xs text-slate-500 font-mono">{doneCount}/{PATCH_PROBLEMS.length} 合格</span>
      </div>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        {/* 左：シナリオ + エディタ */}
        <div className="space-y-4 min-w-0">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">{problem.cwe}</span>
              <h2 className="text-sm font-semibold text-[#0F172A]">{problem.title}</h2>
              {alreadyPassed && <span className="text-[11px] font-semibold text-emerald-700">✓ 合格済み</span>}
            </div>
            <p className="text-sm leading-relaxed text-[#475569]">{problem.scenario}</p>
            <div>
              <div className="text-xs font-semibold text-[#0F172A] mb-1">要件</div>
              <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed text-[#475569]">
                {problem.requirements.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onOpenStudy(problem.relatedModuleId)}
              className="inline-flex items-center gap-1.5 text-xs text-[#2563EB] hover:underline cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              関連する 30 分授業スライドで復習する
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#0F172A]">
                コードエディタ <span className="font-normal text-slate-500">（Tab で 2 スペース / 関数名は変えないでください）</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCodes((c) => ({ ...c, [problem.id]: problem.initialCode }));
                  setRuns((r) => ({ ...r, [problem.id]: undefined }));
                }}
                className="inline-flex items-center gap-1 text-xs text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                初期コードに戻す
              </button>
            </div>
            <CodeEditor
              value={code}
              onChange={(v) => setCodes((c) => ({ ...c, [problem.id]: v }))}
              errorLine={run?.status === "syntax-error" || run?.status === "runtime-error" ? run.line : undefined}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHints((h) => ({ ...h, [problem.id]: Math.min(3, (h[problem.id] ?? 0) + 1) }))}
                disabled={hintLevel >= 3}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 text-xs text-[#0F172A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                ヒント {Math.min(hintLevel + 1, 3)} / 3 を見る
              </button>
              <button
                type="button"
                onClick={() => setShowSolution((s) => !s)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 text-xs text-[#0F172A] hover:bg-slate-50 cursor-pointer"
              >
                {showSolution ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                模範解答 {showSolution ? "を隠す" : "を見る"}
              </button>
            </div>
            {hintLevel > 0 && (
              <ol className="space-y-1.5 text-xs leading-relaxed text-[#475569]">
                {problem.hints.slice(0, hintLevel).map((h, i) => (
                  <li key={i} className="rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5">
                    <span className="font-semibold text-amber-800">ヒント {i + 1}：</span>
                    {h}
                  </li>
                ))}
              </ol>
            )}
            {showSolution && (
              <div className="space-y-2">
                <pre className="overflow-x-auto rounded-md bg-[#0F172A] text-slate-100 text-xs leading-relaxed p-3 font-mono whitespace-pre">{problem.solution}</pre>
                <p className="text-xs leading-relaxed text-[#475569]">{problem.explanation}</p>
              </div>
            )}
          </div>
        </div>

        {/* 右：実行と結果 */}
        <div className="space-y-4 min-w-0 lg:sticky lg:top-16">
          <button
            type="button"
            onClick={runExploits}
            disabled={running}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            {running ? "実行中…" : "攻撃テスト実行（Run Exploits）"}
          </button>

          {run && run.status !== "done" && (
            <div
              role="alert"
              data-run-status={run.status}
              className={`rounded-md border px-3 py-2.5 text-xs leading-relaxed ${
                run.status === "timeout" ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-rose-50 border-rose-300 text-rose-900"
              }`}
            >
              <div className="font-semibold inline-flex items-center gap-1.5">
                {run.status === "timeout" ? <Timer className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                {run.status === "timeout" ? "タイムアウト（無限ループ／ReDoS の可能性）" : run.status === "syntax-error" ? "構文エラー" : "実行エラー"}
              </div>
              <p className="mt-1">{run.message}</p>
              {run.line && <p className="mt-0.5 font-mono">エディタの {run.line} 行目付近</p>}
            </div>
          )}

          {run?.status === "done" && (
            <div
              data-lab-clear={allClear ? "true" : "false"}
              className={`rounded-md border px-3 py-2.5 text-sm font-semibold ${
                allClear ? "bg-emerald-50 border-emerald-300 text-emerald-800" : "bg-slate-50 border-slate-300 text-[#0F172A]"
              }`}
            >
              {allClear
                ? `合格！ すべての攻撃を遮断し、正常系も通りました（${run.elapsedMs}ms）`
                : `まだ未達：攻撃 ${blocked}/${reds.length} 遮断、正常系 ${passed}/${greens.length} 通過`}
            </div>
          )}

          <section className="rounded-lg border border-rose-200 bg-white overflow-hidden" aria-label="Red：攻撃ペイロード">
            <div className="flex items-center justify-between px-3 py-2 bg-rose-50 border-b border-rose-200">
              <h3 className="text-xs font-semibold text-rose-800">Red：攻撃ペイロード（全部 Blocked にする）</h3>
              <span className="text-[11px] font-mono text-rose-800">{run ? `${blocked}/${reds.length}` : `0/${reds.length}`}</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {reds.map((t) => (
                <TestRow key={t.id} t={t} v={verdict[t.id]} running={running} />
              ))}
            </ul>
          </section>

          <section className="rounded-lg border border-emerald-200 bg-white overflow-hidden" aria-label="Green：正常系">
            <div className="flex items-center justify-between px-3 py-2 bg-emerald-50 border-b border-emerald-200">
              <h3 className="text-xs font-semibold text-emerald-800">Green：正常系（全部 Pass させる）</h3>
              <span className="text-[11px] font-mono text-emerald-800">{run ? `${passed}/${greens.length}` : `0/${greens.length}`}</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {greens.map((t) => (
                <TestRow key={t.id} t={t} v={verdict[t.id]} running={running} />
              ))}
            </ul>
          </section>

          <p className="text-[11px] leading-relaxed text-slate-500">
            コードはブラウザ内の使い捨て Worker で実行します（外部通信は遮断。{SANDBOX_TIMEOUT_MS}ms を超えると強制終了）。入力したコードがサーバーへ送られることはありません。
          </p>
        </div>
      </div>
    </div>
  );
}

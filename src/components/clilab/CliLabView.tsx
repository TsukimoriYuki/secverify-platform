"use client";

import { LessonVideoPlayer } from "@/components/video/LessonVideoPlayer";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, RotateCcw, ShieldAlert, TerminalSquare } from "lucide-react";
import { ProgressiveHint } from "@/components/common/ProgressiveHint";
import { buildFs } from "@/data/cliLabFs";
import { CLI_MISSIONS, COMMON_CHIPS, M5_PERSIST, M5_PORTS, MISSION_CHIPS, type CliMission } from "@/data/cliLabData";
import { commonPrefix, complete, createShell, highlightCommand, judgeAnswer, judgeM5, promptDir, runLine, type MissionId, type OutLine, type Seg, type Shell } from "@/lib/cliLabEngine";
import { CLI_LAB_BADGE, CLI_LAB_TOTAL, cliLabCount, markCliLabSolved, useCliLab } from "@/lib/cliLabProgress";

const LEVEL_TONE: Record<CliMission["level"], string> = {
  入門: "bg-emerald-50 text-emerald-700 border-emerald-200",
  実戦: "bg-amber-50 text-amber-700 border-amber-200",
  上級: "bg-rose-50 text-rose-700 border-rose-200",
  総合: "bg-sky-50 text-sky-700 border-sky-200",
};
const SEG_TONE: Record<Seg["kind"], string> = {
  cmd: "text-emerald-300 font-semibold",
  flag: "text-yellow-300",
  str: "text-amber-300",
  pipe: "text-fuchsia-400 font-bold",
  plain: "text-slate-100",
};

type Entry =
  | { id: number; t: "cmd"; text: string; dir: string; stages: number }
  | { id: number; t: "result"; lines: OutLine[]; more: number }
  | { id: number; t: "info"; text: string };

const MAX_SHOW = 400;
const MAX_ENTRIES = 300;
const WELCOME = "prod-app-01 に接続しました（ブラウザ内の模擬環境・読み取り専用）。  help でコマンド一覧、cat ~/README.txt で状況を確認できます。";
const fieldCls = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]";

export function CliLabView() {
  const state = useCliLab();
  const n = cliLabCount(state);
  const shellRef = useRef<Shell | null>(null);
  const idRef = useRef(1);
  const termRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef("");
  const lastTabRef = useRef("");
  const [entries, setEntries] = useState<Entry[]>([{ id: 0, t: "info", text: WELCOME }]);
  const [input, setInput] = useState("");
  const [histPos, setHistPos] = useState(-1);
  const [cwd, setCwd] = useState("/home/analyst");
  const [count, setCount] = useState(0);
  const [lastLines, setLastLines] = useState(0);
  const [active, setActive] = useState<MissionId>("m1");
  const [answer, setAnswer] = useState("");
  const [port, setPort] = useState("");
  const [persist, setPersist] = useState("");
  const [verdict, setVerdict] = useState<{ ok: boolean; message: string } | null>(null);

  const getShell = (): Shell => {
    if (!shellRef.current) shellRef.current = createShell(buildFs());
    return shellRef.current;
  };

  useEffect(() => {
    const el = termRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries]);

  const mission = CLI_MISSIONS.find((m) => m.id === active) ?? CLI_MISSIONS[0];
  const solved = state.solved[mission.id];
  const nid = () => idRef.current++;

  const push = (add: Entry[], clear = false) =>
    setEntries((prev) => {
      const base = clear ? [] : prev;
      return [...base, ...add].slice(-MAX_ENTRIES);
    });

  const submit = () => {
    const line = input;
    const sh = getShell();
    const dir = promptDir(sh.cwd);
    setInput("");
    setHistPos(-1);
    lastTabRef.current = "";
    if (line.trim() === "") {
      push([{ id: nid(), t: "cmd", text: "", dir, stages: 0 }]);
      return;
    }
    const r = runLine(sh, line);
    const add: Entry[] = [{ id: nid(), t: "cmd", text: line, dir, stages: r.stages }];
    if (r.lines.length) add.push({ id: nid(), t: "result", lines: r.lines.slice(0, MAX_SHOW), more: Math.max(0, r.lines.length - MAX_SHOW) });
    push(r.clear ? [] : add, r.clear);
    setCwd(sh.cwd);
    setCount(sh.cmdCount);
    setLastLines(r.lines.length);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const sh = getShell();
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (sh.history.length === 0) return;
      if (histPos === -1) draftRef.current = input;
      const next = histPos === -1 ? sh.history.length - 1 : Math.max(0, histPos - 1);
      setHistPos(next);
      setInput(sh.history[next]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histPos === -1) return;
      if (histPos >= sh.history.length - 1) {
        setHistPos(-1);
        setInput(draftRef.current);
      } else {
        setHistPos(histPos + 1);
        setInput(sh.history[histPos + 1]);
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const c = complete(sh, input);
      if (c.candidates.length === 0) return;
      const word = input.slice(c.start);
      const cp = commonPrefix(c.candidates);
      if (c.candidates.length === 1) {
        const only = c.candidates[0];
        setInput(input.slice(0, c.start) + only + (only.endsWith("/") ? "" : " "));
      } else if (cp.length > word.length) setInput(input.slice(0, c.start) + cp);
      else push([{ id: nid(), t: "info", text: c.candidates.map((x) => x.replace(/^.*\/(?=[^/]+\/?$)/, "")).join("   ") }]);
      lastTabRef.current = input;
    } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      push([], true);
    } else if (e.ctrlKey && e.key.toLowerCase() === "c") {
      e.preventDefault();
      push([{ id: nid(), t: "cmd", text: input + "^C", dir: promptDir(sh.cwd), stages: 0 }]);
      setInput("");
    }
  };

  const reset = () => {
    shellRef.current = null;
    getShell();
    setEntries([{ id: nid(), t: "info", text: "🔄 ターミナルを初期化しました。" + WELCOME }]);
    setInput("");
    setHistPos(-1);
    setCwd("/home/analyst");
    setCount(0);
    setLastLines(0);
    setVerdict(null);
    inputRef.current?.focus();
  };

  const selectMission = (id: MissionId) => {
    setActive(id);
    setAnswer("");
    setPort("");
    setPersist("");
    setVerdict(null);
  };

  const insertChip = (cmd: string) => {
    setInput(cmd);
    setHistPos(-1);
    inputRef.current?.focus();
  };

  const submitAnswer = () => {
    const v = mission.id === "m5" ? (port && persist ? judgeM5(getShell(), port, persist) : { ok: false, message: "ポートと、最初に潰す永続化の両方を選んでください。" }) : judgeAnswer(mission.id, answer);
    setVerdict(v);
    if (v.ok) markCliLabSolved(mission.id);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]" data-testid="cli-lab">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link href="/" prefetch={false} data-cli-lab-back className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden /> SecVerify 本体へ戻る
          </Link>
          <h1 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
            <TerminalSquare className="h-5 w-5 text-[#2563EB]" aria-hidden /> 💻 Linux CLI フォレンジック実験室
          </h1>
          <span className="ml-auto text-xs font-semibold text-[#2563EB]" data-cli-lab-count>
            クリア {n}/{CLI_LAB_TOTAL}
          </span>
        </div>
        {n === CLI_LAB_TOTAL && (
          <p className="border-t border-sky-200 bg-sky-50 px-4 py-2 text-center text-sm font-semibold text-sky-900" data-cli-lab-badge>
            🎉 全ミッション達成！ 実績バッジ「{CLI_LAB_BADGE}」を獲得しました（マイページとスキルシートに反映されます）。
          </p>
        )}
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-5 sm:px-6">
        <LessonVideoPlayer videoId="02_linux_forensics" variant="collapsible" />
        <p className="text-sm leading-relaxed text-[#475569]">
          侵害された本番サーバー <strong>prod-app-01</strong> の、ログと痕跡を、ブラウザ上の黒いシェルで自分の手で調べます。<code>grep</code>・<code>awk</code>・<code>sort</code>・<code>jq</code> などをパイプでつなぎ、攻撃の全体像を明らかにしてください。
        </p>
        <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>本物のシェルではなく、ブラウザ内の模擬環境（TypeScript 製）です。読み取り専用で、外部通信・ファイル変更・コマンド実行はできません。データはすべて架空です。</span>
        </p>

        <nav className="flex gap-2 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="ミッション">
          {CLI_MISSIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active === m.id}
              data-cli-tab={m.id}
              onClick={() => selectMission(m.id)}
              className={`-mb-px inline-flex cursor-pointer items-center gap-1 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold ${active === m.id ? "border-[#2563EB] text-[#0F172A]" : "border-transparent text-slate-500 hover:text-[#0F172A]"}`}
            >
              {state.solved[m.id] && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />}
              M{m.no}
            </button>
          ))}
        </nav>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* 左：ミッション・回答・ヒント・チップ */}
          <section className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-white p-4" data-mission-id={mission.id} data-mission-solved={solved ? "1" : "0"}>
            <header className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold">
                Mission {mission.no}　{mission.title}
              </h2>
              <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${LEVEL_TONE[mission.level]}`}>{mission.level}</span>
              {solved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700" data-cli-clear>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> CLEAR
                </span>
              )}
            </header>
            <p className="text-sm leading-relaxed text-[#475569]">{mission.goal}</p>

            <form
              className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                submitAnswer();
              }}
            >
              {mission.id === "m5" ? (
                <div className="space-y-3" data-cli-m5>
                  <fieldset className="space-y-1">
                    <legend className="text-xs font-semibold text-slate-600">C2 への接続先ポート</legend>
                    <div className="flex flex-wrap gap-2">
                      {M5_PORTS.map((p) => (
                        <label key={p} className={`cursor-pointer rounded-md border px-3 py-1.5 font-mono text-xs ${port === p ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]" : "border-slate-300 bg-white"}`}>
                          <input type="radio" name="m5-port" value={p} checked={port === p} onChange={() => setPort(p)} className="sr-only" data-cli-m5-port={p} />
                          {p}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="space-y-1">
                    <legend className="text-xs font-semibold text-slate-600">最初に無効化すべき永続化ポイント</legend>
                    <div className="space-y-1">
                      {M5_PERSIST.map((p) => (
                        <label key={p.id} className={`block cursor-pointer rounded-md border px-3 py-1.5 text-xs ${persist === p.id ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]" : "border-slate-300 bg-white"}`}>
                          <input type="radio" name="m5-persist" value={p.id} checked={persist === p.id} onChange={() => setPersist(p.id)} className="sr-only" data-cli-m5-persist={p.id} />
                          {p.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              ) : (
                <label className="block text-xs font-semibold text-slate-600">
                  {mission.answerLabel}
                  <input data-cli-answer value={answer} onChange={(e) => { setAnswer(e.target.value); setVerdict(null); }} placeholder={mission.placeholder} maxLength={200} autoComplete="off" spellCheck={false} className={fieldCls} />
                </label>
              )}
              <button type="submit" data-cli-submit className="cursor-pointer rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">
                提出する
              </button>
              {verdict && !verdict.ok && (
                <p className="text-xs font-semibold text-rose-700" role="alert" data-cli-result="ng">
                  ❌ {verdict.message}
                </p>
              )}
              {verdict?.ok && (
                <p className="text-xs font-semibold text-emerald-700" role="status" data-cli-result="ok">
                  ✅ 正解！ 調査で見つけた証跡と一致しました。
                </p>
              )}
            </form>

            <ProgressiveHint hints={mission.hints} resetKey={mission.id} />

            <div className="space-y-1.5" data-cli-chips>
              <p className="text-xs font-semibold text-slate-600">よく使うコマンド（クリックで入力欄へ。Enter で実行）</p>
              <div className="flex flex-wrap gap-1.5">
                {[...COMMON_CHIPS, ...MISSION_CHIPS[mission.id]].map((c) => (
                  <button key={c.label} type="button" data-cli-chip onClick={() => insertChip(c.cmd)} title={c.cmd} className="cursor-pointer rounded border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100">
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {solved && (
              <dl className="space-y-1.5 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-950" data-cli-explain>
                <div>
                  <dt className="inline font-semibold">⚔️ 攻撃：</dt>
                  <dd className="inline">{mission.explain.attack}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">🔍 原因：</dt>
                  <dd className="inline">{mission.explain.cause}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">🛡️ 防御：</dt>
                  <dd className="inline">{mission.explain.defense}</dd>
                </div>
              </dl>
            )}
          </section>

          {/* 右：ターミナル */}
          <section className="min-w-0 space-y-2" aria-label="ターミナル">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">ターミナル</h2>
              <button type="button" data-cli-reset onClick={reset} className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> ターミナル初期化
              </button>
            </div>
            <div
              ref={termRef}
              data-cli-terminal
              onClick={() => inputRef.current?.focus()}
              className="h-[26rem] overflow-auto rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-[12.5px] leading-relaxed text-slate-200 sm:h-[32rem]"
            >
              {entries.map((e) => {
                if (e.t === "info") return <p key={e.id} className="whitespace-pre-wrap break-words text-slate-400">{e.text}</p>;
                if (e.t === "cmd")
                  return (
                    <p key={e.id} className="mt-1 whitespace-pre-wrap break-all" data-cli-cmd-echo>
                      <span className="text-emerald-400">analyst@prod-app-01</span>
                      <span className="text-slate-500">:</span>
                      <span className="text-sky-400">{e.dir}</span>
                      <span className="text-slate-300">$ </span>
                      {highlightCommand(e.text).map((s, i) => (
                        <span key={i} className={SEG_TONE[s.kind]}>
                          {s.text}
                        </span>
                      ))}
                      {e.stages > 1 && <span className="ml-2 rounded bg-fuchsia-500/20 px-1 text-[10px] text-fuchsia-300">⛓ {e.stages} 段パイプ</span>}
                    </p>
                  );
                return (
                  <pre key={e.id} className="m-0 whitespace-pre font-mono" data-cli-output>
                    {e.lines.map((l, i) => (
                      <span key={i} className={l.kind === "err" ? "text-rose-400" : "text-slate-200"}>
                        {l.text}
                        {"\n"}
                      </span>
                    ))}
                    {e.more > 0 && <span className="text-amber-300">…（あと {e.more} 行を省略しました。| head や grep で絞り込みましょう）{"\n"}</span>}
                  </pre>
                );
              })}
              <div className="mt-1 flex flex-wrap items-center">
                <span className="whitespace-nowrap">
                  <span className="text-emerald-400">analyst@prod-app-01</span>
                  <span className="text-slate-500">:</span>
                  <span className="text-sky-400">{promptDir(cwd)}</span>
                  <span className="text-slate-300">$&nbsp;</span>
                </span>
                <input
                  ref={inputRef}
                  data-cli-input
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    setHistPos(-1);
                  }}
                  onKeyDown={onKeyDown}
                  aria-label="ターミナルのコマンド入力"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={600}
                  className="min-w-[8rem] flex-1 bg-transparent font-mono text-[12.5px] text-slate-100 caret-emerald-400 outline-none"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500" data-cli-stats>
              実行 {count} 回 ・ 直近の出力 {lastLines} 行 ・ Tab: 補完 ／ ↑↓: 履歴 ／ Ctrl+L: 画面クリア
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}

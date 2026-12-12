"use client";

import { LessonVideoPlayer } from "@/components/video/LessonVideoPlayer";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Database, RotateCcw, ShieldAlert } from "lucide-react";
import { ProgressiveHint } from "@/components/common/ProgressiveHint";
import { DEFENSE_SAMPLES, SQL_MISSIONS, type SqlMission } from "@/data/sqlLabData";
import {
  checkPin,
  createLab,
  judge,
  judgeDefense,
  loadSqlJs,
  MAX_INPUT,
  type Endpoint,
  type Lab,
  type MissionId,
  type Mode,
  type Outcome,
} from "@/lib/sqliteLabEngine";
import { SQL_LAB_BADGE, SQL_LAB_TOTAL, markSqlLabSolved, sqlLabCount, useSqlLab } from "@/lib/sqlLabProgress";

const LEVEL_TONE: Record<SqlMission["level"], string> = {
  入門: "bg-emerald-50 text-emerald-700 border-emerald-200",
  実戦: "bg-amber-50 text-amber-700 border-amber-200",
  上級: "bg-rose-50 text-rose-700 border-rose-200",
  防御: "bg-sky-50 text-sky-700 border-sky-200",
};

type Boot = { s: "loading" } | { s: "ready"; version: string } | { s: "error"; msg: string };
type Defense = { login: boolean; search: boolean };

const fieldCls = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]";

export function SqlLabView() {
  const state = useSqlLab();
  const n = sqlLabCount(state);
  const labRef = useRef<Lab | null>(null);
  const [boot, setBoot] = useState<Boot>({ s: "loading" });
  const [active, setActive] = useState<MissionId>("m1");
  const [mode, setMode] = useState<Mode>("vulnerable");
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [pinResult, setPinResult] = useState<"idle" | "ok" | "ng">("idle");
  const [m5Target, setM5Target] = useState<"login" | "search">("login");
  const [defense, setDefense] = useState<Defense>({ login: false, search: false });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [compare, setCompare] = useState<number | null>(null);
  const [note, setNote] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    loadSqlJs()
      .then((SQL) => {
        if (cancelled) return;
        const lab = createLab(SQL);
        labRef.current = lab;
        setBoot({ s: "ready", version: lab.version() });
      })
      .catch((e: unknown) => {
        if (!cancelled) setBoot({ s: "error", msg: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
      labRef.current?.close();
      labRef.current = null;
    };
  }, []);

  const mission = SQL_MISSIONS.find((m) => m.id === active) ?? SQL_MISSIONS[0];
  const endpoint: Endpoint = mission.id === "m5" ? m5Target : (mission.endpoint as Endpoint);
  const solved = state.solved[mission.id];

  const selectMission = (id: MissionId) => {
    setActive(id);
    setMode(id === "m5" ? "safe" : "vulnerable");
    setOutcome(null);
    setCompare(null);
    setNote("");
    setPinResult("idle");
  };

  const inputsFor = (ep: Endpoint): string[] => (ep === "login" ? [u, p] : ep === "search" ? [q] : [name]);

  const run = (ep: Endpoint = endpoint, inputs: string[] = inputsFor(ep), md: Mode = mode) => {
    const lab = labRef.current;
    if (!lab) return;
    const o = lab.run(ep, md, inputs);
    setOutcome(o);
    setCompare(md === "safe" ? lab.dryVulnerableCount(ep, inputs) : null);
    setNote("");
    if (mission.id === "m1" || mission.id === "m2" || mission.id === "m3") {
      if (judge(mission.id, o, inputs, lab.truth())) {
        markSqlLabSolved(mission.id);
        setNote("✅ SQLite が実際に、攻撃の成立を示す結果を返しました。ミッションクリア！");
      } else if (md === "safe") {
        setNote("🟢 防御モードでは、入力は SQL として解釈されません。攻撃に挑戦するときは、🔴 脆弱モードに切り替えてください。");
      }
    } else if (mission.id === "m5") {
      const hit = judgeDefense(o, inputs);
      if (hit) {
        const next = { ...defense, [hit]: true };
        setDefense(next);
        if (next.login && next.search) {
          markSqlLabSolved("m5");
          setNote("✅ ログイン・検索の両方で、攻撃ペイロードが 0 件に無害化されました。ミッションクリア！");
        } else {
          setNote(`✅ ${hit === "login" ? "ログイン" : "商品検索"}の攻撃を無力化できました。もう一方も確認しましょう。`);
        }
      } else if (md === "vulnerable") {
        setNote("🔴 脆弱モードです。この確認は、🟢 防御モードで行います。");
      } else {
        setNote("攻撃ペイロード（`'` + OR / UNION / `--` など）を入れて実行してください。検索では UNION SELECT を使います。");
      }
    }
  };

  const submitPin = () => {
    const lab = labRef.current;
    if (!lab) return;
    const ok = checkPin(pin, lab.truth());
    setPinResult(ok ? "ok" : "ng");
    if (ok) markSqlLabSolved("m4");
  };

  const resetDb = () => {
    labRef.current?.resetDb();
    setOutcome(null);
    setCompare(null);
    setPinResult("idle");
    setDefense({ login: false, search: false });
    setNote("🔄 DB を新品に戻しました（PIN は作り直されました）。クリア済みの記録は残ります。");
  };

  const ready = boot.s === "ready";
  const blind = mission.id === "m4";

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]" data-testid="sql-lab">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link href="/" prefetch={false} data-sql-lab-back className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden /> SecVerify 本体へ戻る
          </Link>
          <h1 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
            <Database className="h-5 w-5 text-[#2563EB]" aria-hidden /> 🗄️ SQLite Wasm 実戦ラボ
          </h1>
          <span className="ml-auto text-xs font-semibold text-[#2563EB]" data-sql-lab-count>
            クリア {n}/{SQL_LAB_TOTAL}
          </span>
        </div>
        {n === SQL_LAB_TOTAL && (
          <p className="border-t border-sky-200 bg-sky-50 px-4 py-2 text-center text-sm font-semibold text-sky-900" data-sql-lab-badge>
            🎉 全ミッション達成！ 実績バッジ「{SQL_LAB_BADGE}」を獲得しました（マイページとスキルシートに反映されます）。
          </p>
        )}
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-5 sm:px-6">
        <LessonVideoPlayer videoId="01_sqli" variant="collapsible" />
        <p className="text-sm leading-relaxed text-[#475569]">
          ブラウザの中で動く<strong>本物の SQLite</strong>（sql.js / WebAssembly）に、生の SQL を送り込んで、攻撃・偵察・防御を検証します。DB はこのタブの中だけにあり、何も外へは送られません。壊しても 🔄 で新品に戻せます。
        </p>
        <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>ここで試すのは、ラボ内の架空データへの攻撃だけです。許可のない第三者のシステムへの SQL インジェクションは、不正アクセス禁止法等に抵触するおそれがあります。</span>
        </p>

        {boot.s === "loading" && (
          <p className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-500" role="status" data-sql-boot="loading">
            SQLite（WebAssembly）を起動中…
          </p>
        )}
        {boot.s === "error" && (
          <p className="rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900" role="alert" data-sql-boot="error">
            SQLite の起動に失敗しました：{boot.msg}（WebAssembly に対応した、新しいブラウザでお試しください）
          </p>
        )}
        {ready && (
          <p className="text-xs text-slate-500" data-sql-boot="ready">
            ✅ SQLite {boot.version} 起動済み（同一オリジンの <code>/wasm/sql-wasm.wasm</code> を使用）
          </p>
        )}

        <nav className="flex gap-2 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="ミッション">
          {SQL_MISSIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active === m.id}
              data-sql-tab={m.id}
              onClick={() => selectMission(m.id)}
              className={`-mb-px inline-flex cursor-pointer items-center gap-1 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold ${
                active === m.id ? "border-[#2563EB] text-[#0F172A]" : "border-transparent text-slate-500 hover:text-[#0F172A]"
              }`}
            >
              {state.solved[m.id] && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />}
              M{m.no}
            </button>
          ))}
        </nav>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* 左：ミッション・入力・モード・ヒント */}
          <section className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-white p-4" data-mission-id={mission.id} data-mission-solved={solved ? "1" : "0"}>
            <header className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold">
                Mission {mission.no}　{mission.title}
              </h2>
              <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${LEVEL_TONE[mission.level]}`}>{mission.level}</span>
              {solved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700" data-sql-clear>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> CLEAR
                </span>
              )}
            </header>
            <p className="text-sm leading-relaxed text-[#475569]">{mission.goal}</p>
            <p className="break-words text-xs text-[#64748B]">対象: {mission.target}</p>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="実行モード">
              <button
                type="button"
                data-sql-mode="vulnerable"
                aria-pressed={mode === "vulnerable"}
                onClick={() => setMode("vulnerable")}
                className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-semibold ${mode === "vulnerable" ? "border-rose-500 bg-rose-50 text-rose-800" : "border-slate-300 text-slate-500"}`}
              >
                🔴 脆弱（文字列連結）
              </button>
              <button
                type="button"
                data-sql-mode="safe"
                aria-pressed={mode === "safe"}
                onClick={() => setMode("safe")}
                className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-semibold ${mode === "safe" ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-slate-300 text-slate-500"}`}
              >
                🟢 防御（? プレースホルダー）
              </button>
              <button
                type="button"
                data-sql-reset
                onClick={resetDb}
                disabled={!ready}
                className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> DB 初期化
              </button>
            </div>

            {mission.id === "m5" && (
              <div className="space-y-2" data-sql-m5>
                <div className="flex flex-wrap items-center gap-2 text-xs" role="group" aria-label="確認する対象">
                  {(["login", "search"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      data-sql-m5-target={t}
                      aria-pressed={m5Target === t}
                      onClick={() => {
                        setM5Target(t);
                        setOutcome(null);
                      }}
                      className={`cursor-pointer rounded-md border px-3 py-1.5 font-semibold ${m5Target === t ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]" : "border-slate-300 text-slate-500"}`}
                    >
                      {t === "login" ? "ログイン" : "商品検索"} {defense[t] ? "✅" : "⬜"}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DEFENSE_SAMPLES.filter((s) => s.target === m5Target).map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      data-sql-sample
                      onClick={() => {
                        if (s.target === "login") {
                          setU(s.inputs[0]);
                          setP(s.inputs[1] ?? "");
                        } else setQ(s.inputs[0]);
                      }}
                      className="cursor-pointer rounded border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
            >
              {endpoint === "login" && (
                <>
                  <label className="block text-xs font-semibold text-slate-600">
                    username
                    <input data-sql-input="username" value={u} onChange={(e) => setU(e.target.value)} maxLength={MAX_INPUT} autoComplete="off" spellCheck={false} className={fieldCls} />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    password
                    <input data-sql-input="password" value={p} onChange={(e) => setP(e.target.value)} maxLength={MAX_INPUT} autoComplete="off" spellCheck={false} className={fieldCls} />
                  </label>
                </>
              )}
              {endpoint === "search" && (
                <label className="block text-xs font-semibold text-slate-600">
                  商品検索（q）
                  <input data-sql-input="q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={MAX_INPUT} autoComplete="off" spellCheck={false} className={fieldCls} />
                </label>
              )}
              {endpoint === "exists" && (
                <label className="block text-xs font-semibold text-slate-600">
                  ユーザー名（name）
                  <input data-sql-input="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_INPUT} autoComplete="off" spellCheck={false} className={fieldCls} />
                </label>
              )}
              <button
                type="submit"
                data-sql-run
                disabled={!ready}
                className="cursor-pointer rounded-md bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                ▶ 実行
              </button>
            </form>

            {blind && (
              <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
                <label className="block text-xs font-semibold text-slate-600">
                  特定した admin の recovery_pin（6 桁）を提出
                  <input
                    data-sql-pin
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value);
                      setPinResult("idle");
                    }}
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="off"
                    className={fieldCls}
                  />
                </label>
                <button type="button" data-sql-pin-submit onClick={submitPin} disabled={!ready || !pin.trim()} className="cursor-pointer rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
                  提出する
                </button>
                {pinResult === "ng" && <p className="text-xs font-semibold text-rose-700" role="alert" data-sql-pin-result="ng">❌ PIN が一致しません。DB を初期化していないか、桁ごとに確認してみましょう。</p>}
                {pinResult === "ok" && <p className="text-xs font-semibold text-emerald-700" role="status" data-sql-pin-result="ok">✅ 正解！ブラインド SQLi で PIN を特定できました。</p>}
              </div>
            )}

            {note && (
              <p className="rounded-md border border-slate-200 bg-slate-50 p-2 text-xs leading-relaxed text-slate-700" role="status" data-sql-note>
                {note}
              </p>
            )}

            <ProgressiveHint hints={mission.hints} resetKey={mission.id} />

            {solved && (
              <dl className="space-y-1.5 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-950" data-sql-explain>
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

          {/* 右：SQL インスペクタと結果 */}
          <section className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-white p-4" aria-label="SQL インスペクタと実行結果" data-sql-inspector>
            <h2 className="text-sm font-semibold">実行された SQL インスペクタ</h2>
            {!outcome ? (
              <p className="text-xs text-slate-500">「▶ 実行」を押すと、SQLite へ実際に渡された SQL と、返ってきた結果がここに出ます。</p>
            ) : (
              <>
                <p className="text-[11px] text-slate-500">
                  {outcome.mode === "vulnerable" ? "🔴 脆弱モード：入力を連結した生 SQL を、そのまま SQLite へ渡しました。" : "🟢 防御モード：SQL は ? のまま渡し、入力はバインド値として別に渡しました。"}　<span className="whitespace-nowrap">（{outcome.ms} ms）</span>
                </p>
                <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100" data-sql-executed>
                  {outcome.parts.map((pt, i) =>
                    pt.user ? (
                      <mark key={i} className="rounded bg-amber-300 px-0.5 text-slate-900" data-sql-user-input>
                        {pt.text}
                      </mark>
                    ) : (
                      <span key={i}>{pt.text}</span>
                    ),
                  )}
                </pre>
                {outcome.mode === "safe" && (
                  <p className="break-all rounded-md bg-emerald-50 p-2 font-mono text-[11px] text-emerald-900" data-sql-binds>
                    バインド値: {outcome.binds.length ? outcome.binds.map((b) => JSON.stringify(b)).join(", ") : "（なし）"}
                  </p>
                )}
                {outcome.error ? (
                  <div className="rounded-md border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900" role="alert" data-sql-error>
                    <p className="font-semibold">SQLite エラー</p>
                    <p className="mt-1 break-all font-mono">{outcome.error}</p>
                  </div>
                ) : blind ? (
                  <p
                    className={`rounded-md border p-3 text-sm font-semibold ${outcome.rows.length ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-slate-300 bg-slate-50 text-slate-700"}`}
                    data-sql-blind={outcome.rows.length ? "hit" : "miss"}
                  >
                    {outcome.rows.length ? "✅ 該当あり（1 件ヒット）" : "— 該当なし（0 件）"}
                    <span className="ml-2 text-[11px] font-normal text-slate-500">この API は、中身を返さず、有無だけを返します。</span>
                  </p>
                ) : (
                  <div data-sql-result={outcome.rows.length}>
                    <p className="mb-1 text-xs font-semibold text-slate-600">
                      結果：{outcome.rows.length} 件{outcome.truncated ? "（先頭の一部のみ表示）" : ""}
                    </p>
                    {outcome.rows.length > 0 && (
                      <div className="max-w-full overflow-x-auto rounded-md border border-slate-200">
                        <table className="min-w-full text-left font-mono text-xs">
                          <thead className="bg-slate-100 text-slate-600">
                            <tr>
                              {outcome.columns.map((c, i) => (
                                <th key={i} className="whitespace-nowrap px-2 py-1 font-semibold">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {outcome.rows.map((r, ri) => (
                              <tr key={ri} className="border-t border-slate-100 align-top">
                                {r.map((c, ci) => (
                                  <td key={ci} className="max-w-[18rem] break-all px-2 py-1">
                                    {c === null ? <em className="text-slate-400">NULL</em> : String(c)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
                {outcome.mode === "safe" && compare !== null && (
                  <p className="rounded-md bg-sky-50 p-2 text-xs leading-relaxed text-sky-900" data-sql-compare>
                    🔬 対照実験：同じ入力を 🔴 脆弱モードで実行していたら、<strong>{compare} 件</strong>返っていました。防御モードでは {outcome.rows.length} 件です。
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

"use client";

import { useState } from "react";
import { GlossaryText } from "@/components/scaffolding/GlossaryText";
import { orderFor } from "@/lib/shuffle";

export interface ReverseHookSpec {
  id: string;
  title: string;
  /** ① の導入文 */
  intro: string;
  inputLabel: string;
  initial: string;
  chips: { label: string; value: string }[];
  /** 擬似リクエストの表示（入力値から組み立てる） */
  request: (v: string) => string;
  /** 擬似サーバーの応答（脆弱な実装。実際の通信はしない） */
  simulate: (v: string) => { breached: boolean; log: string[] };
  think: { question: string; options: [string, string, string]; answer: 0 | 1 | 2; explain: string };
  essence: string[];
  fix: { beforeLabel: string; before: string; afterLabel: string; after: string; note: string };
}

const Num = ({ n, active }: { n: number; active: boolean }) => (
  <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${active ? "bg-[#0F172A] text-white" : "bg-slate-200 text-slate-500"}`}>{n}</span>
);

/** 「概念 → 例題」ではなく、「① 衝撃の結果 → ② なぜ？ → ③ 仕組み → ④ 修正」の順で導入する。すべてブラウザ内の擬似動作。 */
export function ReverseHookCard({ spec }: { spec: ReverseHookSpec }) {
  const [value, setValue] = useState(spec.initial);
  const [ran, setRan] = useState<null | { breached: boolean; log: string[] }>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [essenceDone, setEssenceDone] = useState(false);
  const thinkReady = ran?.breached === true;
  const correct = picked !== null && picked === spec.think.answer;
  const essenceReady = picked !== null;

  return (
    <section className="rounded-xl border-2 border-[#0F172A] bg-white p-4 sm:p-5 space-y-5" aria-label={spec.title} data-testid="reverse-hook">
      <header>
        <p className="text-[11px] font-semibold text-rose-600">🔥 逆算フック：先に「結果」を見よう</p>
        <h2 className="mt-0.5 text-base font-bold text-[#0F172A]">{spec.title}</h2>
      </header>

      {/* ① 衝撃の実行結果 */}
      <div className="space-y-2">
        <div className="flex items-center gap-2"><Num n={1} active />
          <h3 className="text-sm font-semibold text-[#0F172A]">衝撃の実行結果（擬似リクエスト）</h3></div>
        <p className="text-sm leading-relaxed text-[#475569]"><GlossaryText text={spec.intro} /></p>
        <label className="block text-xs font-semibold text-[#0F172A]" htmlFor={`${spec.id}-input`}>{spec.inputLabel}</label>
        <input
          id={`${spec.id}-input`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          spellCheck={false}
          className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-[#0F172A] outline-none focus:border-[#2563EB]"
        />
        <div className="flex flex-wrap gap-1.5">
          {spec.chips.map((c) => (
            <button key={c.label} type="button" onClick={() => { setValue(c.value); setRan(null); }} className="h-8 rounded-full border border-slate-300 px-3 text-[11px] font-medium text-[#334155] hover:bg-slate-50 cursor-pointer">
              {c.label}
            </button>
          ))}
        </div>
        <pre className="overflow-x-auto rounded-md bg-[#0F172A] p-3 text-[11px] leading-relaxed text-slate-100 whitespace-pre-wrap break-all"><code>{spec.request(value)}</code></pre>
        <button type="button" onClick={() => setRan(spec.simulate(value))} data-testid="hook-run" className="h-10 rounded-md bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer">
          ▶ 擬似リクエストを送る（ブラウザ内のデモ）
        </button>
        {ran && (
          <pre data-testid="hook-log" aria-live="polite" className={`overflow-x-auto rounded-md border p-3 text-[11px] leading-relaxed whitespace-pre-wrap break-all ${ran.breached ? "border-rose-300 bg-rose-50 text-rose-900" : "border-emerald-300 bg-emerald-50 text-emerald-900"}`}>
            {ran.log.join("\n")}
          </pre>
        )}
        {ran && !ran.breached && <p className="text-xs text-[#64748B]">正常な応答です。チップの「攻撃」を選ぶか、入力を書き換えて、もう一度送ってみましょう。</p>}
      </div>

      {/* ② なぜ起きた？ */}
      <div className={`space-y-2 ${thinkReady ? "" : "opacity-50"}`}>
        <div className="flex items-center gap-2"><Num n={2} active={thinkReady} />
          <h3 className="text-sm font-semibold text-[#0F172A]">なぜ起きた？（1 問の思考チェック）</h3></div>
        {!thinkReady ? (
          <p className="text-xs text-[#64748B]">①で突破（流出）を起こすと解放されます。</p>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-[#0F172A]">{spec.think.question}</p>
            <div className="space-y-2">
              {orderFor(spec.id + "-think").map((oi) => {
                const isAns = oi === spec.think.answer;
                const cls = picked === null ? "border-slate-200 hover:bg-slate-50" : isAns ? "border-emerald-300 bg-emerald-50" : picked === oi ? "border-rose-300 bg-rose-50" : "border-slate-200 opacity-60";
                return (
                  <button key={oi} type="button" disabled={picked !== null} onClick={() => setPicked(oi)} className={`w-full min-h-11 rounded-md border px-3 py-2 text-left text-sm leading-relaxed cursor-pointer disabled:cursor-default ${cls}`}>
                    {spec.think.options[oi]}
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <p className="rounded-md bg-slate-50 px-3 py-2 text-xs leading-relaxed text-[#475569]" aria-live="polite">
                <span className={`font-semibold ${correct ? "text-emerald-700" : "text-rose-700"}`}>{correct ? "正解！ " : "惜しい！ "}</span>
                {spec.think.explain}
              </p>
            )}
          </>
        )}
      </div>

      {/* ③ 本質の仕組み */}
      <div className={`space-y-2 ${essenceReady ? "" : "opacity-50"}`}>
        <div className="flex items-center gap-2"><Num n={3} active={essenceReady} />
          <h3 className="text-sm font-semibold text-[#0F172A]">本質の仕組み</h3></div>
        {!essenceReady ? (
          <p className="text-xs text-[#64748B]">②に答えると解放されます。</p>
        ) : (
          <>
            <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#334155]">
              {spec.essence.map((e, i) => <li key={i}><GlossaryText text={e} /></li>)}
            </ul>
            {!essenceDone && <button type="button" onClick={() => setEssenceDone(true)} data-testid="hook-next" className="h-9 rounded-md border border-slate-300 px-3 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 cursor-pointer">仕組みがわかった → 修正を見る</button>}
          </>
        )}
      </div>

      {/* ④ 修正 Before / After */}
      <div className={`space-y-2 ${essenceDone ? "" : "opacity-50"}`}>
        <div className="flex items-center gap-2"><Num n={4} active={essenceDone} />
          <h3 className="text-sm font-semibold text-[#0F172A]">修正 Before / After</h3></div>
        {!essenceDone ? (
          <p className="text-xs text-[#64748B]">③を読むと解放されます。</p>
        ) : (
          <div className="space-y-2" data-testid="hook-fix">
            <div className="grid gap-3 md:grid-cols-2">
              <FixCode label={spec.fix.beforeLabel} code={spec.fix.before} tone="bad" />
              <FixCode label={spec.fix.afterLabel} code={spec.fix.after} tone="good" />
            </div>
            <p className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs leading-relaxed text-[#1E3A8A]">{spec.fix.note}</p>
          </div>
        )}
      </div>
    </section>
  );
}

function FixCode({ label, code, tone }: { label: string; code: string; tone: "bad" | "good" }) {
  const head = tone === "bad" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800";
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-slate-200">
      <div className={`border-b px-3 py-1.5 text-xs font-semibold ${head}`}>{label}</div>
      <pre className="overflow-x-auto bg-[#0F172A] p-3 text-[11px] leading-relaxed text-slate-100 whitespace-pre"><code>{code}</code></pre>
    </div>
  );
}

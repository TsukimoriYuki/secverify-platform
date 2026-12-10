"use client";

import { useEffect, useMemo, useState } from "react";
import type { AttackFlow, FlowStep } from "@/data/attackFlowTypes";

type Mode = "attack" | "defense";

const W = 360;
const BOX_W = 232;
const BOX_H = 54;
const GAP = 62;
const TOP = 12;
const CX = W / 2;

const THEME = {
  attack: { line: "#DC2626", soft: "#FEF2F2", chipBorder: "#F97316", chipText: "#B91C1C", ring: "#EA580C", badge: "#B91C1C" },
  defense: { line: "#0891B2", soft: "#ECFEFF", chipBorder: "#10B981", chipText: "#047857", ring: "#059669", badge: "#047857" },
} as const;

/** 全角は幅を広めに見積もる（SVG の text は実測できないための近似） */
const textWidth = (s: string, size: number) => [...s].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? size : size * 0.6), 0);

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/**
 * ステップ再生できる「動く攻撃フロー図解」。外部ライブラリは使わず、React + SVG（SMIL）のみ。
 * 攻撃ルート／防御ルートを切り替え、前へ・次へ・自動再生で通信の流れを追える。
 * prefers-reduced-motion のときは、パケットの移動アニメーションを止めて静止表示にする。
 */
export function AttackFlowDiagram({ flow }: { flow: AttackFlow }) {
  const [mode, setMode] = useState<Mode>("attack");
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion();

  const steps: FlowStep[] = flow[mode];
  const last = steps.length - 1;
  const cur = steps[Math.min(step, last)];
  const th = THEME[mode];

  // 自動再生：最後まで進んだら止まる
  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => {
      if (step >= last) setPlaying(false);
      else setStep((s) => s + 1);
    }, 3200);
    return () => window.clearTimeout(t);
  }, [playing, step, last]);

  const pos = useMemo(() => {
    const m = new Map<string, { i: number; top: number; mid: number; bottom: number }>();
    flow.actors.forEach((a, i) => {
      const top = TOP + i * (BOX_H + GAP);
      m.set(a.id, { i, top, mid: top + BOX_H / 2, bottom: top + BOX_H });
    });
    return m;
  }, [flow.actors]);
  const height = TOP * 2 + flow.actors.length * BOX_H + (flow.actors.length - 1) * GAP;

  const from = pos.get(cur.from);
  const to = pos.get(cur.to);
  const self = cur.from === cur.to;
  const down = !!from && !!to && to.i > from.i;
  const y1 = from ? (self ? from.bottom : down ? from.bottom : from.top) : 0;
  const y2 = to ? (self ? from!.bottom : down ? to.top : to.bottom) : 0;
  // チップは、矢印の行き先に近い隙間に置く（途中のノードに隠れないため）
  const chipY = !to ? 0 : self ? (to.i === flow.actors.length - 1 ? to.top - GAP / 2 : to.bottom + GAP / 2) : down ? to.top - GAP / 2 : to.bottom + GAP / 2;
  const chipW = Math.min(W - 16, textWidth(cur.chip, 12) + 22);

  const switchMode = (m: Mode) => {
    setMode(m);
    setStep(0);
    setPlaying(false);
  };
  const next = () => setStep((s) => Math.min(s + 1, last));
  const prev = () => setStep((s) => Math.max(s - 1, 0));
  const toggleAuto = () => {
    if (playing) setPlaying(false);
    else {
      if (step >= last) setStep(0);
      setPlaying(true);
    }
  };

  const btn = "min-h-10 rounded-md border px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <section className="rounded-xl border border-slate-300 bg-white p-4 space-y-3" aria-label={`${flow.title}（動く図解）`} data-testid="attack-flow">
      <header className="space-y-1">
        <h3 className="text-sm font-semibold text-[#0F172A]">🎞 動く図解：{flow.title}</h3>
        <p className="text-xs text-[#475569]">通信の流れを 1 ステップずつ再生します。攻撃ルートと防御ルートを切り替えて、どこで遮断されるかを比べましょう。</p>
      </header>

      <div role="tablist" aria-label="ルートの切り替え" className="grid grid-cols-2 gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "attack"}
          onClick={() => switchMode("attack")}
          className={`min-h-10 rounded-md border px-2 py-2 text-xs font-bold cursor-pointer ${mode === "attack" ? "border-orange-500 bg-gradient-to-r from-red-600 to-orange-500 text-white" : "border-slate-300 bg-white text-[#475569] hover:bg-slate-50"}`}
        >
          ⚔️ 攻撃ルートを見る
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "defense"}
          onClick={() => switchMode("defense")}
          className={`min-h-10 rounded-md border px-2 py-2 text-xs font-bold cursor-pointer ${mode === "defense" ? "border-emerald-500 bg-gradient-to-r from-cyan-600 to-emerald-600 text-white" : "border-slate-300 bg-white text-[#475569] hover:bg-slate-50"}`}
        >
          🛡️ 防御ルートを見る
        </button>
      </div>

      <div className="mx-auto w-full max-w-[420px] rounded-lg border bg-slate-50" style={{ borderColor: th.line + "55" }}>
        <svg viewBox={`0 0 ${W} ${height}`} className="block h-auto w-full" role="img" aria-label={`${flow.title}の${mode === "attack" ? "攻撃" : "防御"}ルート。ステップ ${step + 1} / ${steps.length}：${cur.text}`}>
          <defs>
            <marker id={`ah-${flow.id}-${mode}`} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0 L8,4 L0,8 z" fill={th.line} />
            </marker>
          </defs>

          {/* 通信経路（ノードの背面） */}
          {from && to && !self && (
            <g key={`${mode}-${step}-line`}>
              <line x1={CX} y1={y1} x2={CX} y2={y2} stroke={th.line} strokeWidth="3" strokeDasharray={cur.blocked ? "6 5" : undefined} markerEnd={`url(#ah-${flow.id}-${mode})`} />
              {!reduced && (
                <circle r="6" fill={th.ring} stroke="#fff" strokeWidth="1.5">
                  <animateMotion dur="1.5s" repeatCount="indefinite" path={`M${CX},${y1} L${CX},${y2}`} />
                </circle>
              )}
            </g>
          )}

          {/* アクター */}
          {flow.actors.map((a) => {
            const p = pos.get(a.id)!;
            const active = a.id === cur.from || a.id === cur.to;
            const isTarget = a.id === cur.to;
            return (
              <g key={a.id}>
                <rect x={(W - BOX_W) / 2} y={p.top} width={BOX_W} height={BOX_H} rx="10" fill="#fff" stroke={active ? th.line : "#CBD5E1"} strokeWidth={active ? 3 : 1.5} />
                <text x={(W - BOX_W) / 2 + 14} y={p.top + 25} fontSize="20" dominantBaseline="middle">
                  {a.icon}
                </text>
                <text x={(W - BOX_W) / 2 + 46} y={p.top + (a.sub ? 22 : 28)} fontSize="13" fontWeight="700" fill="#0F172A" dominantBaseline="middle">
                  {a.label}
                </text>
                {a.sub && (
                  <text x={(W - BOX_W) / 2 + 46} y={p.top + 40} fontSize="10.5" fill="#64748B" dominantBaseline="middle">
                    {a.sub}
                  </text>
                )}
                {isTarget && cur.blocked && (
                  <g>
                    <rect x={(W + BOX_W) / 2 - 66} y={p.top - 9} width="62" height="18" rx="9" fill={mode === "defense" ? "#047857" : "#B91C1C"} />
                    <text x={(W + BOX_W) / 2 - 35} y={p.top} fontSize="10.5" fontWeight="700" fill="#fff" textAnchor="middle" dominantBaseline="middle">
                      {mode === "defense" ? "🛡 遮断" : "⛔ 拒否"}
                    </text>
                  </g>
                )}
                {isTarget && !cur.blocked && self && !reduced && (
                  <rect x={(W - BOX_W) / 2 - 4} y={p.top - 4} width={BOX_W + 8} height={BOX_H + 8} rx="13" fill="none" stroke={th.ring} strokeWidth="2">
                    <animate attributeName="opacity" values="1;0.2;1" dur="1.4s" repeatCount="indefinite" />
                  </rect>
                )}
              </g>
            );
          })}

          {/* ペイロードのチップ */}
          {to && (
            <g>
              <rect x={CX - chipW / 2} y={chipY - 12} width={chipW} height="24" rx="12" fill={th.soft} stroke={th.chipBorder} strokeWidth="1.5" />
              <text x={CX} y={chipY} fontSize="12" fontWeight="700" fill={th.chipText} textAnchor="middle" dominantBaseline="middle" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
                {cur.chip}
              </text>
            </g>
          )}
        </svg>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="再生コントロール">
          <button type="button" onClick={prev} disabled={step === 0} className={`${btn} border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50`}>
            ◀ 前へ
          </button>
          <button type="button" onClick={next} disabled={step >= last} className={`${btn} border-[#0F172A] bg-[#0F172A] text-white hover:bg-[#1E293B]`}>
            次へ ▶
          </button>
          <button type="button" onClick={toggleAuto} aria-pressed={playing} className={`${btn} ${playing ? "border-amber-500 bg-amber-50 text-amber-800" : "border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50"}`}>
            {playing ? "⏸ 自動再生（停止）" : "▶ 自動再生"}
          </button>
          <div className="ml-auto flex items-center gap-1.5" aria-label={`ステップ ${step + 1} / ${steps.length}`}>
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`ステップ ${i + 1} へ`}
                aria-current={i === step}
                onClick={() => {
                  setStep(i);
                  setPlaying(false);
                }}
                className={`h-3 rounded-full cursor-pointer transition-all ${i === step ? "w-6" : "w-3"} ${i <= step ? "" : "bg-slate-300"}`}
                style={i <= step ? { backgroundColor: th.line } : undefined}
              />
            ))}
          </div>
        </div>
        <p className="rounded-md p-3 text-sm leading-relaxed text-[#0F172A]" style={{ backgroundColor: th.soft }} aria-live="polite" data-testid="flow-caption">
          <span className="mr-1 text-xs font-bold" style={{ color: th.chipText }}>
            {step + 1} / {steps.length}
          </span>
          {cur.text}
        </p>
      </div>
    </section>
  );
}

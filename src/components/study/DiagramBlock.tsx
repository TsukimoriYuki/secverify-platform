import React from "react";
import { ArrowRight } from "lucide-react";
import { DiagramNode, DiagramPart, DiagramRole, DiagramStep, StudyDiagram } from "@/data/studyData";

/**
 * 構造データ（ノード・ステップ・部品）から描く図解ブロック。
 * 座標・SVG パスは持たず、flex / grid の自動配置だけで組むので、文字が重なったり枠からはみ出したりしない。
 * 長い文言は折り返し（break-words）、狭い幅では 1 列に落ちる。
 */

const ROLE_STYLE: Record<DiagramRole, { chip: string; label: string }> = {
  attacker: { chip: "border-rose-300 bg-rose-50 text-rose-900", label: "攻撃者" },
  client: { chip: "border-sky-300 bg-sky-50 text-sky-900", label: "利用者・ブラウザ" },
  server: { chip: "border-slate-300 bg-slate-50 text-slate-900", label: "サーバー" },
  internal: { chip: "border-amber-300 bg-amber-50 text-amber-900", label: "内部・外部資源" },
  defense: { chip: "border-emerald-300 bg-emerald-50 text-emerald-900", label: "検証・防御" },
};

const PART_STYLE: Record<NonNullable<DiagramPart["highlight"]>, string> = {
  danger: "border-rose-200 bg-rose-50/60",
  safe: "border-emerald-200 bg-emerald-50/60",
  neutral: "border-slate-200 bg-slate-50",
};

type StepTone = "danger" | "safe" | "neutral";

function stepTone(step: DiagramStep, byId: Map<string, DiagramNode>): StepTone {
  if (step.danger) return "danger";
  const f = byId.get(step.from);
  const t = byId.get(step.to);
  if (f?.role === "defense" || t?.role === "defense") return "safe";
  return "neutral";
}

const STEP_STYLE: Record<StepTone, { row: string; num: string; arrow: string; label: string }> = {
  danger: { row: "border-rose-200 bg-rose-50/50", num: "bg-rose-600 text-white", arrow: "text-rose-600", label: "text-rose-900" },
  safe: { row: "border-emerald-200 bg-emerald-50/50", num: "bg-emerald-600 text-white", arrow: "text-emerald-600", label: "text-emerald-900" },
  neutral: { row: "border-slate-200 bg-white", num: "bg-slate-600 text-white", arrow: "text-slate-500", label: "text-slate-800" },
};

function NodeChip({ node }: { node: DiagramNode | undefined; }) {
  if (!node) return <span className="text-xs text-slate-400">?</span>;
  return (
    <span className={`inline-block max-w-full rounded-md border px-2 py-1 text-xs font-semibold leading-snug break-words ${ROLE_STYLE[node.role].chip}`}>
      {node.label}
    </span>
  );
}

function NodeStrip({ nodes }: { nodes: DiagramNode[] }) {
  return (
    <div className="flex flex-wrap gap-2" aria-label="登場するもの">
      {nodes.map((n) => (
        <div key={n.id} className={`rounded-md border px-2.5 py-1.5 min-w-0 ${ROLE_STYLE[n.role].chip}`}>
          <div className="text-[10px] uppercase tracking-wide opacity-70">{ROLE_STYLE[n.role].label}</div>
          <div className="text-xs font-semibold leading-snug break-words">{n.label}</div>
        </div>
      ))}
    </div>
  );
}

function Steps({ nodes, steps }: { nodes: DiagramNode[]; steps: DiagramStep[] }) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return (
    <ol className="space-y-1.5">
      {steps.map((s, i) => {
        const tone = stepTone(s, byId);
        const st = STEP_STYLE[tone];
        return (
          <li key={i} className={`grid grid-cols-[1.5rem_1fr] sm:grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-x-2 gap-y-1 rounded-md border px-2.5 py-1.5 ${st.row}`}>
            <span className={`row-span-3 sm:row-span-1 self-start sm:self-center inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${st.num}`}>{i + 1}</span>
            <span className="min-w-0"><NodeChip node={byId.get(s.from)} /></span>
            <span className={`flex min-w-0 items-center gap-1.5 text-xs leading-snug ${st.label}`}>
              <ArrowRight className={`h-3.5 w-3.5 shrink-0 ${st.arrow}`} aria-hidden />
              <span className="break-words min-w-0">{s.label}</span>
            </span>
            <span className="min-w-0"><NodeChip node={byId.get(s.to)} /></span>
          </li>
        );
      })}
    </ol>
  );
}

function Parts({ parts }: { parts: DiagramPart[] }) {
  return (
    <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
      {parts.map((p, i) => (
        <div key={i} className={`rounded-md border px-3 py-2 min-w-0 ${PART_STYLE[p.highlight ?? "neutral"]}`}>
          <div className="text-[11px] font-semibold text-slate-500">{p.label}</div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900 break-all leading-snug">{p.value}</div>
          {p.note && <div className="mt-1 text-[11px] leading-snug text-slate-600 break-words">{p.note}</div>}
        </div>
      ))}
    </div>
  );
}

export function DiagramBlock({ diagram }: { diagram: StudyDiagram }) {
  // 将来の差し替え: 動画・画像の指定があれば構造データより優先する
  if (diagram.videoUrl) {
    return (
      <figure className="space-y-1.5">
        <video src={diagram.videoUrl} controls playsInline className="w-full rounded-md border border-slate-200 bg-black" />
        {diagram.caption && <figcaption className="text-[11px] text-slate-500">{diagram.caption}</figcaption>}
      </figure>
    );
  }
  if (diagram.diagramUrl) {
    return (
      <figure className="space-y-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={diagram.diagramUrl} alt={diagram.caption ?? "図解"} className="w-full rounded-md border border-slate-200 bg-white" />
        {diagram.caption && <figcaption className="text-[11px] text-slate-500">{diagram.caption}</figcaption>}
      </figure>
    );
  }
  const hasFlow = Boolean(diagram.nodes?.length && diagram.steps?.length);
  return (
    <figure className="space-y-3">
      {diagram.parts && diagram.parts.length > 0 && <Parts parts={diagram.parts} />}
      {hasFlow && (
        <>
          <NodeStrip nodes={diagram.nodes!} />
          <Steps nodes={diagram.nodes!} steps={diagram.steps!} />
        </>
      )}
      {diagram.caption && <figcaption className="text-[11px] leading-snug text-slate-500">{diagram.caption}</figcaption>}
    </figure>
  );
}

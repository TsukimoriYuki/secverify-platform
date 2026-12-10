"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { ScaffoldingPilot as PilotData } from "@/data/scaffoldingPilotData";
import { ReverseHookCard } from "@/components/scaffolding/ReverseHookCard";
import { DepthLens } from "@/components/scaffolding/DepthLens";
import { CodeStickies } from "@/components/scaffolding/CodeStickies";
import { AttackFlowDiagram } from "@/components/scaffolding/AttackFlowDiagram";
import type { AttackFlow } from "@/data/attackFlowTypes";
import { requestNavigate } from "@/lib/appNav";

/** 動く攻撃フロー図解のデータ（別チャンク）を、該当テーマのときだけ読み込む */
function FlowLoader({ id }: { id: string }) {
  const [flow, setFlow] = useState<AttackFlow | null>(null);
  useEffect(() => {
    let alive = true;
    import("@/data/attackFlowData").then((m) => {
      if (alive) setFlow(m.FLOWS[id] ?? null);
    });
    return () => {
      alive = false;
    };
  }, [id]);
  return flow ? <AttackFlowDiagram key={flow.id} flow={flow} /> : null;
}

export type PilotPart = "hook" | "middle" | "bridge";

/** 該当モジュールを開いたときだけ、足場 UI の教材データ（別チャンク）を読み込んで差し込む。対象外のモジュールでは何も描画しない。 */
export function ScaffoldingPilot({ id, part }: { id: string; part: PilotPart }) {
  const [pilot, setPilot] = useState<PilotData | null>(null);
  useEffect(() => {
    let alive = true;
    import("@/data/scaffoldingPilotData").then((m) => {
      const p = m.PILOTS[id];
      if (alive) setPilot(p ?? null);
    });
    return () => {
      alive = false;
    };
  }, [id]);
  if (!pilot) return null;

  if (part === "hook") return <ReverseHookCard spec={pilot.hook} />;
  if (part === "middle") {
    return (
      <div className="space-y-4" data-testid="pilot-middle">
        <FlowLoader id={id} />
        <DepthLens {...pilot.lens} />
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-[#0F172A]">実務のコードで確かめる（付箋つき）</h3>
          <CodeStickies {...pilot.stickies} />
        </section>
      </div>
    );
  }
  return (
    <section className="rounded-lg border border-[#2563EB]/30 bg-blue-50/40 p-4 space-y-3" aria-label="関連演習への橋渡し" data-testid="pilot-bridge">
      <div>
        <h3 className="text-sm font-semibold text-[#0F172A]">{pilot.bridge.title}</h3>
        <p className="text-xs text-[#475569]">{pilot.bridge.note}</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {pilot.bridge.actions.map((a) => (
          <button key={a.label} type="button" onClick={() => requestNavigate(a.action)} className="min-h-10 rounded-md bg-[#0F172A] px-3 py-2 text-left text-xs font-semibold text-white hover:bg-[#1E293B] inline-flex items-center gap-1.5 cursor-pointer">
            {a.label}
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        ))}
      </div>
    </section>
  );
}

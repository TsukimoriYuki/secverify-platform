"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { CheckCircle2 } from "lucide-react";
import { ChallengePortfolioView } from "@/components/ChallengePortfolioView";
import { INCIDENT_CASE_INDEX } from "@/data/labIndex";
import { useLabProgress } from "@/lib/labProgress";
import { PracticePilotPanel } from "@/components/scaffolding/PracticePilotPanel";
import type { LabPassInfo } from "@/components/sandbox/PatchSandboxView";

// 追加ケースの証拠データは、そのケースを開いたときだけ読み込む
const IncidentCaseView = dynamic(() => import("@/components/incident/IncidentCaseView").then((m) => m.IncidentCaseView), {
  ssr: false,
  loading: () => <p className="py-12 text-center text-sm text-slate-400">読み込み中…</p>,
});

type CapstoneProps = React.ComponentProps<typeof ChallengePortfolioView>;

interface Props extends CapstoneProps {
  onLabPass: (info: LabPassInfo) => void;
  onOpenStudy: (studyId: string) => void;
}

const CAPSTONE_ID = "case03-capstone";

const CARDS: { id: string; no: number; level: string; minutes: string; title: string; tone: string }[] = [
  { id: "case01-ato", no: 1, level: "初級", minutes: "約 8 分", title: "深夜の不正ログインとアカウント乗っ取り", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { id: "case02-key-leak", no: 2, level: "中級", minutes: "約 12 分", title: "公開リポジトリへの API キー誤コミット", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  { id: CAPSTONE_ID, no: 3, level: "上級", minutes: "卒業試験", title: "エッジプロキシ経由の顧客データ持ち出し", tone: "bg-violet-50 text-violet-700 border-violet-200" },
];

export function IncidentHub({ onLabPass, onOpenStudy, ...capstone }: Props) {
  const [caseId, setCaseId] = useState<string>(INCIDENT_CASE_INDEX[0]);
  const labs = useLabProgress();
  // 証拠データの読み込みは、インシデント調査の画面を実際に開いたときから（初期表示では読み込まない）。一度開いたら保持する
  const [opened, setOpened] = useState(false);
  if (capstone.isActive && !opened) setOpened(true);
  const a = capstone.answersState;
  const capstoneDone = a.q1Solved && a.q2Solved && a.q3Solved;
  const isDone = (id: string) => (id === CAPSTONE_ID ? capstoneDone : labs.incident[id]?.passed === true);
  const doneCount = INCIDENT_CASE_INDEX.filter(isDone).length;

  return (
    <div className="space-y-4">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold text-[#0F172A]">インシデント調査</h1>
          <span className="ml-auto text-xs text-slate-500 font-mono">
            {doneCount}/{INCIDENT_CASE_INDEX.length} ケース完了
          </span>
        </div>
        <div className="grid sm:grid-cols-3 gap-2" role="tablist" aria-label="インシデント調査のケース">
          {CARDS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={caseId === c.id}
              data-case-tab={c.id}
              onClick={() => setCaseId(c.id)}
              className={`text-left rounded-lg border p-3 cursor-pointer transition-colors ${caseId === c.id ? "border-[#0F172A] bg-white shadow-sm" : "border-slate-200 bg-white hover:border-slate-400"}`}
            >
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-mono font-semibold text-slate-700">Case {String(c.no).padStart(2, "0")}</span>
                <span className={`px-1.5 py-0.5 rounded border font-semibold ${c.tone}`}>{c.level}</span>
                <span className="text-slate-500">{c.minutes}</span>
                {isDone(c.id) && <CheckCircle2 className="ml-auto w-4 h-4 text-emerald-600" aria-label="完了" />}
              </div>
              <div className="mt-1 text-xs font-semibold text-[#0F172A] leading-snug">{c.title}</div>
            </button>
          ))}
        </div>
      </div>
      {caseId !== CAPSTONE_ID && opened && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-6">
          <IncidentCaseView key={caseId} caseId={caseId} onPass={onLabPass} onOpenStudy={onOpenStudy} />
        </div>
      )}
      {/* Case 03（既存の卒業試験）は常に生かしておき、切り替えても、計測中の時間や入力を失わない */}
      <div className={caseId === CAPSTONE_ID ? "block" : "hidden"}>
        <ChallengePortfolioView {...capstone} isActive={capstone.isActive && caseId === CAPSTONE_ID} />
      </div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-8">
        <PracticePilotPanel id="incident" light title="基礎を確かめる：ログ調査と攻撃チェーン（動く図解つき）" />
      </div>
    </div>
  );
}

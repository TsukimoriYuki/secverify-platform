"use client";

import { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Clock, Search, XCircle } from "lucide-react";
import { INCIDENT_CASES, type IncidentCase } from "@/data/incidentCasesData";
import { recordLabAttempt, useLabProgress } from "@/lib/labProgress";
import { requestNavigate } from "@/lib/appNav";
import { loadSolved, saveSolved } from "@/lib/incidentProgress";
import type { LabPassInfo } from "@/components/sandbox/PatchSandboxView";

interface Props {
  caseId: string;
  onPass: (info: LabPassInfo) => void;
  onOpenStudy: (studyId: string) => void;
}

const LEVEL_STYLE: Record<IncidentCase["level"], string> = {
  初級: "bg-emerald-50 text-emerald-700 border-emerald-200",
  中級: "bg-amber-50 text-amber-700 border-amber-200",
  上級: "bg-violet-50 text-violet-700 border-violet-200",
};

function EvidenceTable({ ev }: { ev: IncidentCase["evidences"][number] }) {
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? ev.rows.filter((r) => r.some((c) => c.toLowerCase().includes(k))) : ev.rows;
  }, [ev.rows, q]);
  return (
    <section className="rounded-lg border border-slate-200 bg-white overflow-hidden" aria-label={ev.title}>
      <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold text-[#0F172A]">{ev.title}</h3>
        <label className="ml-auto relative">
          <span className="sr-only">{ev.title} を絞り込む</span>
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="絞り込み（IP・ユーザー…）"
            className="pl-7 pr-2 py-1 text-xs rounded border border-slate-300 bg-white w-48 max-w-full"
          />
        </label>
      </div>
      <p className="px-3 pt-2 text-[11px] text-slate-500">{ev.caption}</p>
      <div className="overflow-x-auto p-3 pt-2">
        <table className="w-full text-[11px] font-mono border-collapse">
          <thead>
            <tr className="text-left text-slate-500">
              {ev.columns.map((c) => (
                <th key={c} className="pr-3 pb-1 font-semibold whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-100 align-top">
                {r.map((c, j) => (
                  <td key={j} className="pr-3 py-1 text-slate-700 whitespace-nowrap">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={ev.columns.length} className="py-2 text-slate-400">
                  一致する行がありません
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function IncidentCaseView({ caseId, onPass, onOpenStudy }: Props) {
  const c = INCIDENT_CASES.find((x) => x.id === caseId);
  const progress = useLabProgress();
  // 問題ごとの状態：solved（正解済み）と、直近の誤答の選択肢
  const [solved, setSolved] = useState<Record<string, string>>(() => (c ? loadSolved(c) : {}));
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [tab, setTab] = useState(0);
  if (!c) return null;

  const total = c.questions.length;
  const solvedCount = c.questions.filter((q) => solved[q.id]).length;
  const allDone = solvedCount === total;
  const passedBefore = progress.incident[c.id]?.passed === true;

  const choose = (qid: string, optId: string) => {
    const q = c.questions.find((x) => x.id === qid);
    if (!q || solved[qid]) return;
    if (optId === q.answer) {
      const next = { ...solved, [qid]: optId };
      setSolved(next);
      saveSolved(c.id, next);
      setWrong((w) => {
        const rest = { ...w };
        delete rest[qid];
        return rest;
      });
      if (c.questions.every((x) => next[x.id])) {
        const first = recordLabAttempt("incident", c.id, true);
        if (first) onPass({ kind: "incident", id: c.id, title: `インシデント調査 Case ${String(c.no).padStart(2, "0")}. ${c.title}`, cwe: "IR" });
      }
    } else {
      setWrong((w) => ({ ...w, [qid]: optId }));
      recordLabAttempt("incident", c.id, false);
    }
  };

  const reset = () => {
    setSolved({});
    setWrong({});
    saveSolved(c.id, {});
  };

  return (
    <div className="space-y-5" data-incident-case={c.id}>
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">Case {String(c.no).padStart(2, "0")}</span>
          <h2 className="text-sm font-semibold text-[#0F172A]">{c.title}</h2>
          <span data-incident-level={c.level} className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${LEVEL_STYLE[c.level]}`}>{c.level}</span>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <Clock className="w-3.5 h-3.5" />
            約 {c.minutes} 分
          </span>
          {(passedBefore || allDone) && <span className="text-[11px] font-semibold text-emerald-700">✓ クリア済み</span>}
        </div>
        <p className="text-sm leading-relaxed text-[#475569]">{c.brief}</p>
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-xs font-mono text-slate-500" data-incident-progress={solvedCount}>
            進捗 {solvedCount}/{total}
          </span>
          {solvedCount > 0 && (
            <button type="button" onClick={reset} data-incident-reset className="text-xs text-slate-600 hover:text-rose-700 underline cursor-pointer">
              最初からやり直す
            </button>
          )}
          <button type="button" onClick={() => onOpenStudy(c.relatedStudyId)} className="inline-flex items-center gap-1.5 text-xs text-[#2563EB] hover:underline cursor-pointer">
            <BookOpen className="w-3.5 h-3.5" />
            関連する講座で復習する
          </button>
          <button type="button" onClick={() => requestNavigate({ kind: "audit", id: c.id === "case01-ato" ? "117" : "105" })} className="text-xs text-[#2563EB] hover:underline cursor-pointer">
            PR 監査で、同じ種類の原因コードを読む
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className="space-y-3 min-w-0">
          <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="証拠">
            {c.evidences.map((e, i) => (
              <button
                key={e.id}
                type="button"
                role="tab"
                aria-selected={tab === i}
                onClick={() => setTab(i)}
                className={`px-3 py-1.5 rounded-md border text-xs whitespace-nowrap cursor-pointer ${tab === i ? "bg-[#0F172A] text-white border-[#0F172A]" : "bg-white text-[#475569] border-slate-200 hover:border-slate-400"}`}
              >
                証拠 {i + 1}
              </button>
            ))}
          </div>
          <EvidenceTable key={c.evidences[tab].id} ev={c.evidences[tab]} />
        </div>

        <div className="space-y-4 min-w-0">
          {c.questions.map((q, qi) => {
            const done = Boolean(solved[q.id]);
            const bad = wrong[q.id];
            return (
              <section key={q.id} data-question={q.id} data-solved={done ? "true" : "false"} className={`rounded-lg border p-4 space-y-3 ${done ? "border-emerald-300 bg-emerald-50/40" : "border-slate-200 bg-white"}`}>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Q{qi + 1}. {q.prompt}
                </h3>
                <div className="space-y-1.5" role="radiogroup" aria-label={`Q${qi + 1}`}>
                  {q.options.map((o) => {
                    const isRight = done && o.id === q.answer;
                    const isBad = bad === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={isRight}
                        disabled={done}
                        onClick={() => choose(q.id, o.id)}
                        className={`w-full text-left text-xs leading-relaxed rounded-md border px-3 py-2 transition-colors ${
                          isRight ? "border-emerald-400 bg-emerald-50 text-emerald-900" : isBad ? "border-rose-300 bg-rose-50 text-rose-900" : "border-slate-200 bg-white text-[#0F172A] hover:border-slate-400 cursor-pointer disabled:cursor-default"
                        }`}
                      >
                        <span className="inline-flex items-start gap-1.5">
                          {isRight ? <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 text-emerald-600 shrink-0" /> : isBad ? <XCircle className="w-3.5 h-3.5 mt-0.5 text-rose-600 shrink-0" /> : null}
                          <span>{o.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {bad && !done && (
                  <p role="alert" className="text-xs rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-amber-900">
                    <span className="font-semibold">ヒント：</span>
                    {q.hint}
                  </p>
                )}
                {done && (
                  <div className="grid gap-1.5 text-xs leading-relaxed" data-explain>
                    <div className="rounded bg-rose-50/70 border border-rose-200 px-2.5 py-1.5">
                      <span className="font-semibold text-rose-800">💥 何が起きたか：</span>
                      {q.explain.what}
                    </div>
                    <div className="rounded bg-amber-50/70 border border-amber-200 px-2.5 py-1.5">
                      <span className="font-semibold text-amber-800">🔍 どこを見るべきか：</span>
                      {q.explain.where}
                    </div>
                    <div className="rounded bg-emerald-50/70 border border-emerald-200 px-2.5 py-1.5">
                      <span className="font-semibold text-emerald-800">🛡️ 実務での初動鉄則：</span>
                      {q.explain.rule}
                    </div>
                  </div>
                )}
              </section>
            );
          })}

          {allDone && (
            <div role="status" data-incident-clear="true" className="rounded-lg border-2 border-emerald-500 bg-emerald-50 p-4 space-y-2">
              <div className="text-sm font-semibold text-emerald-900">調査完了！ 全問正解です</div>
              <p className="text-xs text-emerald-900">調査結果のまとめ（インシデント報告書の骨子）</p>
              <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed text-emerald-950">
                {c.report.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
              <button type="button" onClick={reset} className="text-xs text-[#2563EB] hover:underline cursor-pointer">
                もう一度解く
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

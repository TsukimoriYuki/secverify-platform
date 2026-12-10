"use client";

import { useState } from "react";
import { CheckCircle2, Copy, ExternalLink, ShieldAlert, Terminal, XCircle } from "lucide-react";
import { ProgressiveHint } from "@/components/common/ProgressiveHint";
import { CODESPACES_URL, DOCKER_CLEANUP, DOCKER_COMMANDS, REAL_MISSIONS, checkRealFlag, type RealMission } from "@/data/realLabData";
import { REAL_LAB_BADGE, REAL_LAB_TOTAL, markRealLabSolved, realLabCount, useRealLab } from "@/lib/realLabProgress";
import { BrowserLabCards } from "@/components/sandbox/BrowserLabCards";
import { copyText } from "@/lib/clipboard";

const LEVEL_TONE: Record<RealMission["level"], string> = {
  初級: "bg-emerald-50 text-emerald-700 border-emerald-200",
  中級: "bg-amber-50 text-amber-700 border-amber-200",
  上級: "bg-rose-50 text-rose-700 border-rose-200",
};

/** 演習タブの「🐳 実機ラボ (PC)」。ミッション本文とハッシュは、このタブを開いたときだけ読み込まれる。 */
export function RealLabView() {
  const state = useRealLab();
  const n = realLabCount(state);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const copyCmd = async () => {
    setCopied((await copyText(DOCKER_COMMANDS)) ? "ok" : "fail");
    window.setTimeout(() => setCopied("idle"), 2200);
  };

  return (
    <div className="space-y-5" data-testid="real-lab">
      <BrowserLabCards />
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-4" data-real-lab-launcher>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#0F172A]">🐳 実機ラボ（PC / Docker）</h2>
          <span className="text-xs font-semibold text-[#2563EB]" data-real-lab-count>
            クリア {n}/{REAL_LAB_TOTAL}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-[#475569]">
          本物の <code>nmap</code> / <code>curl</code> / <code>sqlite3</code> / <code>tshark</code> / <code>python3</code> で、隔離されたコンテナの中の脆弱なアプリを攻撃し、旗（<code>FLAG{"{...}"}</code>）を集めます。旗は、ここに提出します。
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border border-slate-200 p-3 space-y-2">
            <p className="text-sm font-semibold text-[#0F172A]">🚀 GitHub Codespaces で起動（無料枠・PC 推奨）</p>
            <p className="text-xs text-[#64748B] leading-relaxed">ブラウザだけで起動します。ターミナルは、そのまま攻撃用コンテナです。</p>
            <a
              href={CODESPACES_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-real-lab-codespaces
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Codespaces で開く <ExternalLink className="w-3.5 h-3.5" aria-hidden />
            </a>
          </div>
          <div className="rounded-md border border-slate-200 p-3 space-y-2">
            <p className="text-sm font-semibold text-[#0F172A]">💻 ローカル Docker で起動</p>
            <pre className="overflow-x-auto rounded bg-slate-900 p-2 text-[11px] leading-relaxed text-emerald-300 whitespace-pre-wrap break-all" data-real-lab-commands>
              {DOCKER_COMMANDS}
            </pre>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copyCmd}
                data-real-lab-copy
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden /> コマンドをコピー
              </button>
              <span className="text-xs text-[#64748B]" role="status">
                {copied === "ok" ? "コピーしました" : copied === "fail" ? "コピーできませんでした。手で選んでコピーしてください" : `終了：${DOCKER_CLEANUP}`}
              </span>
            </div>
          </div>
        </div>
        <p className="flex items-start gap-2 rounded-md bg-amber-50 border border-amber-200 p-3 text-xs leading-relaxed text-amber-900">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
          <span>
            ツールは、<strong>このレンジの隔離コンテナの中だけ</strong>で実行してください。許可のない第三者のシステムへの nmap・SQL インジェクション等は、不正アクセス禁止法等に抵触するおそれがあります。レンジは外部・LAN・ホストから到達できない設計です（ホストへ公開するポートはありません）。PC での実行を推奨します。
          </span>
        </p>
        {n === REAL_LAB_TOTAL && (
          <p className="rounded-md border border-sky-300 bg-sky-50 p-3 text-sm font-semibold text-sky-900" data-real-lab-badge>
            🎉 全ミッション達成！ バッジ「{REAL_LAB_BADGE}」を獲得しました（マイページとスキルシートに反映されます）。
          </p>
        )}
      </section>

      {REAL_MISSIONS.map((m) => (
        <MissionCard key={m.id} m={m} solved={state.solved[m.id]} />
      ))}
    </div>
  );
}

function MissionCard({ m, solved }: { m: RealMission; solved: boolean }) {
  const [value, setValue] = useState("");
  const [result, setResult] = useState<"idle" | "ng" | "ok">(solved ? "ok" : "idle");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!value.trim() || busy) return;
    setBusy(true);
    const ok = await checkRealFlag(m.id, value);
    setBusy(false);
    setResult(ok ? "ok" : "ng");
    if (ok) markRealLabSolved(m.id);
  };
  const showExplain = solved || result === "ok";

  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 space-y-3" data-mission-id={m.id} data-mission-solved={solved ? "1" : "0"}>
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-[#0F172A]">
          Mission {m.no}　{m.title}
        </h3>
        <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${LEVEL_TONE[m.level]}`}>{m.level}</span>
        {showExplain && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden /> CLEAR
          </span>
        )}
      </header>
      <p className="text-sm leading-relaxed text-[#475569]">{m.goal}</p>
      <dl className="grid gap-1 text-xs text-[#64748B] sm:grid-cols-2">
        <div className="flex gap-1.5">
          <dt className="font-semibold shrink-0">推奨ツール:</dt>
          <dd className="inline-flex flex-wrap items-center gap-1">
            <Terminal className="w-3.5 h-3.5" aria-hidden />
            {m.tools.join(" / ")}
          </dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="font-semibold shrink-0">対象:</dt>
          <dd className="break-all">{m.target}</dd>
        </div>
      </dl>
      <ol className="list-decimal pl-5 text-xs leading-relaxed text-[#475569] space-y-0.5">
        {m.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>

      <ProgressiveHint hints={m.hints} resetKey={m.id} />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (result === "ng") setResult("idle");
          }}
          placeholder="FLAG{...}"
          aria-label={`Mission ${m.no} の旗`}
          data-flag-input
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
        />
        <button
          type="submit"
          disabled={busy || !value.trim()}
          data-flag-submit
          className="rounded-md bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          提出
        </button>
      </form>
      {result === "ng" && (
        <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-700" role="alert" data-flag-result="ng">
          <XCircle className="w-4 h-4" aria-hidden /> 旗が違います。レンジの中で見つけた FLAG{"{...}"} を、そのまま貼り付けてください。ヒントも使えます。
        </p>
      )}
      {showExplain && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-950 space-y-1" data-flag-result="ok">
          <p className="font-semibold">✅ 正解！ 解説（攻撃・原因・防御）</p>
          <p>
            <strong>攻撃:</strong> {m.explain.attack}
          </p>
          <p>
            <strong>原因:</strong> {m.explain.cause}
          </p>
          <p>
            <strong>防御:</strong> {m.explain.defense}
          </p>
        </div>
      )}
    </article>
  );
}

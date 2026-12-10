"use client";

import { useRef, useState } from "react";
import { Check, ClipboardCopy, Download, Upload } from "lucide-react";
import { applyBackup, buildBackup, currentSummary, parseBackup, type BackupSummary } from "@/lib/progressBackup";

type Parsed = { data: Parameters<typeof applyBackup>[0]; summary: BackupSummary; exportedAt: string };

const ROWS: { key: keyof BackupSummary; label: string; unit: string }[] = [
  { key: "courses", label: "講座・ステージ", unit: "件" },
  { key: "prAudits", label: "PR 監査", unit: "問" },
  { key: "patch", label: "Patch Sandbox", unit: "問" },
  { key: "burp", label: "Mini Burp", unit: "本" },
  { key: "incident", label: "インシデント調査", unit: "件" },
  { key: "badges", label: "イベントバッジ", unit: "個" },
  { key: "secretBadges", label: "隠し称号", unit: "個" },
  { key: "realLab", label: "実機ラボ", unit: "/4" },
  { key: "sqlLab", label: "SQLite ラボ", unit: "/5" },
  { key: "cliLab", label: "CLI 調査ラボ", unit: "/5" },
  { key: "pcapLab", label: "パケット解析ラボ", unit: "/5" },
  { key: "questSteps", label: "3 分クエスト", unit: "ステップ" },
  { key: "streakDays", label: "連続ストリーク", unit: "日" },
];

/** 進捗のバックアップ（書き出し）と復元（読み込み）。サーバーには何も送らず、このブラウザの中だけで完結する。 */
export function ProgressBackupSection() {
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [current, setCurrent] = useState<BackupSummary | null>(null);
  const [done, setDone] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = () => {
    const { file, filename, skipped } = buildBackup();
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setNote(`${filename} を書き出しました（${Object.keys(file.data).length} 項目${skipped.length ? `、壊れていた ${skipped.length} 項目は除外` : ""}）。`);
  };

  const doCopy = async () => {
    const { file } = buildBackup();
    try {
      await navigator.clipboard.writeText(JSON.stringify(file));
      setCopied(true);
      setNote("バックアップの JSON をコピーしました。メモアプリなどに、貼り付けて保管できます。");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNote("コピーできませんでした。代わりに「ファイルで書き出す」をお使いください。");
    }
  };

  const check = (src: string) => {
    setDone("");
    setNote("");
    const r = parseBackup(src);
    if (!r.ok) {
      setParsed(null);
      setError(r.error);
      return;
    }
    setError("");
    setParsed({ data: r.data, summary: r.summary, exportedAt: r.exportedAt });
    setCurrent(currentSummary());
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2_100_000) {
      setParsed(null);
      setError("ファイルが大きすぎます（上限は約 2MB です）。");
      return;
    }
    const s = await f.text();
    setText("");
    check(s);
    if (fileRef.current) fileRef.current.value = "";
  };

  const restore = () => {
    if (!parsed) return;
    const r = applyBackup(parsed.data);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setDone(`${r.applied} 項目を復元しました。画面を更新します…`);
    window.setTimeout(() => window.location.reload(), 600);
  };

  return (
    <section className="space-y-3" aria-label="学習進捗のバックアップと復元" data-testid="progress-backup">
      <h2 className="text-sm font-semibold text-zinc-100">学習進捗のバックアップ ＆ 復元</h2>
      <div className="border border-white/10 rounded-md bg-sv-1 p-4 space-y-4 text-xs text-zinc-300">
        <p className="leading-relaxed text-zinc-400">
          進捗は、このブラウザの中（localStorage）にだけ保存されています。機種変更・PC とスマホの移行・キャッシュ削除の前に、書き出しておくと、あとで復元できます。データは、サーバーには送られません。
        </p>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={doExport} data-backup-export className="inline-flex h-9 items-center gap-1.5 rounded-md bg-cyan-400 px-3 font-semibold text-zinc-950 hover:bg-cyan-300 cursor-pointer">
            <Download className="h-3.5 w-3.5" />
            ファイルで書き出す
          </button>
          <button type="button" onClick={doCopy} data-backup-copy className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/20 px-3 font-semibold hover:bg-white/5 cursor-pointer">
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
            {copied ? "コピーしました" : "JSON をコピー"}
          </button>
        </div>
        {note && <p className="text-emerald-300" role="status" data-backup-note>{note}</p>}

        <div className="space-y-2 border-t border-white/10 pt-4">
          <h3 className="font-semibold text-zinc-100">バックアップから復元する</h3>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/20 px-3 font-semibold hover:bg-white/5 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              ファイルを選ぶ
              <input ref={fileRef} type="file" accept="application/json,.json" data-backup-file className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
            </label>
            <span className="text-zinc-500">または、JSON を貼り付け：</span>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            aria-label="バックアップの JSON を貼り付け"
            data-backup-text
            placeholder='{"format":"secverify-backup", ...}'
            className="w-full rounded-md border border-white/15 bg-black/40 p-2 font-mono text-[11px] text-zinc-200 outline-none focus:border-cyan-400"
          />
          <button type="button" onClick={() => check(text)} disabled={!text.trim()} data-backup-check className="h-9 rounded-md border border-white/20 px-3 font-semibold hover:bg-white/5 disabled:opacity-40 cursor-pointer">
            内容を検証する
          </button>
        </div>

        {error && (
          <p role="alert" data-backup-error className="rounded-md border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-rose-200">
            ❌ {error}（既存の進捗は、変更されていません）
          </p>
        )}

        {parsed && (
          <div className="space-y-3 rounded-md border border-amber-400/40 bg-amber-400/5 p-3" data-backup-preview>
            <p className="font-semibold text-amber-200">
              この内容で、現在の進捗を上書きします（出力日時：{parsed.exportedAt.slice(0, 16).replace("T", " ")}）
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[280px] text-left font-mono tabular-nums">
                <thead>
                  <tr className="text-zinc-500">
                    <th className="py-1 pr-3 font-normal">項目</th>
                    <th className="py-1 pr-3 font-normal">現在</th>
                    <th className="py-1 font-normal">復元後</th>
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((r) => (
                    <tr key={r.key} className="border-t border-white/5">
                      <td className="py-1 pr-3 font-sans text-zinc-300">{r.label}</td>
                      <td className="py-1 pr-3 text-zinc-400">{current ? current[r.key] : "-"}{r.unit}</td>
                      <td className="py-1 text-amber-200">{parsed.summary[r.key]}{r.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-zinc-400">ファイルに含まれる {parsed.summary.keys} 項目だけを上書きします。含まれない項目は、そのまま残ります。</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={restore} data-backup-confirm className="h-9 rounded-md bg-amber-400 px-4 font-semibold text-zinc-950 hover:bg-amber-300 cursor-pointer">
                上書きして復元する
              </button>
              <button type="button" onClick={() => { setParsed(null); setError(""); }} className="h-9 rounded-md border border-white/20 px-3 hover:bg-white/5 cursor-pointer">
                やめる
              </button>
            </div>
          </div>
        )}
        {done && <p className="text-emerald-300" role="status" data-backup-done>✅ {done}</p>}
      </div>
    </section>
  );
}

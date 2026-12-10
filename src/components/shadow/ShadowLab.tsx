"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CTF_FINISHER_TITLE, RECON_MASTER_TITLE, markCtfSolved, markReconVisited, useRecon } from "@/lib/reconProgress";

/**
 * 隠しページ。クライアント完結のミニ CTF（認証ではなく、遊びの実績）。
 * 答えの照合は SHA-256 で行い、ソースを grep しても答えがそのまま出ないようにしている。
 */
const HASH = {
  q1: "261e80241756af6d2619a41d876a210820625bf7f4443b9479252ac59476e7dc",
  q2: "2d15af1ec18cac32542927417fe66b5aafdc9db3175bd815e1359144deea0726",
  q3: "7d98769d45b055bcb7fb1d5e4841f9ed7737f84f182772e0d32e3b05b74ccca4",
} as const;
type QId = keyof typeof HASH;

const HEX = "55315a37636d566a6232356661584e665956396f59574a706448303d";
const JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJndWVzdC0wMDQyIiwicm9sZSI6InVzZXIiLCJpc3MiOiJzZWN2ZXJpZnktbGFiIiwiZXhwIjoxODkzNDU2MDAwLCJkZWJ1Z19ub3RlIjoiU1Z7and0X3BheWxvYWRfaXNfbm90X3NlY3JldH0iLCJhZG1pbiI6ZmFsc2V9.c2lnbmF0dXJlLW5vdC12ZXJpZmllZA";
const OBF = `const k = [...input].map(c => String.fromCharCode(c.charCodeAt(0) ^ 0x13)).join("");
if (k === "garpv>$$") unlock();   // input は何なら通る？`;

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const QUESTIONS: { id: QId; title: string; body: React.ReactNode; hint: string; placeholder: string }[] = [
  {
    id: "q1",
    title: "Q1  二重にくるまれた旗（Hex → Base64）",
    body: (
      <>
        <p>転送ログから、次の文字列を拾いました。Hex を文字に直すと、Base64 になっています。さらに戻すと、旗（SV{"{…}"} 形式）が現れます。</p>
        <pre className="overflow-x-auto rounded bg-black/60 p-2 text-emerald-300 text-xs break-all whitespace-pre-wrap">{HEX}</pre>
      </>
    ),
    hint: "Hex 2 桁 = 1 文字（ASCII）。出てきた文字列の末尾が = なら、Base64 の合図です。",
    placeholder: "SV{...}",
  },
  {
    id: "q2",
    title: "Q2  署名されていない JWT",
    body: (
      <>
        <p>ゲストの JWT です。ペイロード（2 番目のブロック・Base64Url）をデコードし、取り残された「デバッグ用のメモ」から旗を読み取ってください。なお、署名は検証されておらず、claims は偽装できます。</p>
        <pre className="overflow-x-auto rounded bg-black/60 p-2 text-emerald-300 text-xs break-all whitespace-pre-wrap">{JWT}</pre>
      </>
    ),
    hint: "ドットで 3 つに分け、真ん中を Base64Url でデコード（- は +、_ は /、長さは = で補う）。",
    placeholder: "SV{...}",
  },
  {
    id: "q3",
    title: "Q3  難読化された条件式",
    body: (
      <>
        <p>フロントのスクリプトに、次の条件式が見つかりました。unlock() を呼ぶ input（8 文字、小文字・数字・ハイフン）を、逆算してください。</p>
        <pre className="overflow-x-auto rounded bg-black/60 p-2 text-emerald-300 text-xs whitespace-pre-wrap">{OBF}</pre>
      </>
    ),
    hint: "XOR は、同じ値でもう一度 XOR すると元に戻ります。k の各文字に 0x13 を XOR してみましょう。",
    placeholder: "8 文字",
  },
];

export function ShadowLab() {
  const recon = useRecon();
  const [vals, setVals] = useState<Record<QId, string>>({ q1: "", q2: "", q3: "" });
  const [msg, setMsg] = useState<Partial<Record<QId, "ok" | "ng">>>({});
  const [hintOpen, setHintOpen] = useState<Partial<Record<QId, boolean>>>({});

  useEffect(() => {
    markReconVisited();
  }, []);

  const submit = async (id: QId) => {
    const ok = (await sha256(vals[id].trim())) === HASH[id];
    setMsg((m) => ({ ...m, [id]: ok ? "ok" : "ng" }));
    if (ok) markCtfSolved(id);
  };

  const done = recon.ctf.q1 && recon.ctf.q2 && recon.ctf.q3;
  const shareText = "SecVerify のトップページを解析して隠しラボ（/shadow-lab）を発見した！ #SecVerify";
  const shareUrl = `https://x.com/intent/tweet?${new URLSearchParams({ text: shareText }).toString()}`;

  return (
    <main className="min-h-screen bg-black text-emerald-300 font-mono px-4 py-8" data-shadow-lab>
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="space-y-2 border border-emerald-500/30 bg-emerald-950/20 p-4 rounded">
          <p className="text-xs text-emerald-500">$ ssh analyst@shadow-lab --restricted</p>
          <h1 className="text-xl font-bold text-emerald-200">Shadow Recon Lab — 分析者限定ルーム</h1>
          <p className="text-sm text-emerald-400/90 leading-relaxed">
            ようこそ、観察眼のある分析者へ。ここは、LP の隠し導線を見つけた人だけの小部屋です。ミニ CTF を 3 問用意しました（すべてこの端末の中で完結します）。
          </p>
          <p className="text-xs text-amber-300" data-recon-badge>🏅 獲得：{RECON_MASTER_TITLE}</p>
        </header>

        {QUESTIONS.map((q) => (
          <section key={q.id} className="space-y-2 border border-emerald-500/20 p-4 rounded" data-ctf={q.id}>
            <h2 className="font-semibold text-emerald-200">
              {q.title} {recon.ctf[q.id] && <span className="text-amber-300">✔ CLEAR</span>}
            </h2>
            <div className="text-sm text-emerald-300/90 space-y-2 leading-relaxed">{q.body}</div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label={`${q.id} answer`}
                value={vals[q.id]}
                onChange={(e) => setVals((v) => ({ ...v, [q.id]: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && submit(q.id)}
                placeholder={q.placeholder}
                className="flex-1 min-w-[180px] bg-black border border-emerald-500/40 rounded px-2 py-1.5 text-sm text-emerald-200 outline-none focus:border-emerald-300"
              />
              <button type="button" onClick={() => submit(q.id)} className="rounded border border-emerald-400/60 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-400/10 cursor-pointer">
                送信
              </button>
              <button type="button" onClick={() => setHintOpen((h) => ({ ...h, [q.id]: !h[q.id] }))} className="text-xs text-emerald-500 underline cursor-pointer">
                ヒント
              </button>
            </div>
            {hintOpen[q.id] && <p className="text-xs text-amber-300">💡 {q.hint}</p>}
            {msg[q.id] === "ok" && <p className="text-xs text-emerald-200">✅ 正解です。</p>}
            {msg[q.id] === "ng" && <p className="text-xs text-rose-300">❌ 違うようです。もう一度。</p>}
          </section>
        ))}

        {done && (
          <div className="border border-amber-400/60 bg-amber-400/10 rounded p-4 text-amber-200 text-sm" data-ctf-finisher>
            🎉 全問クリア！ 称号を獲得しました：{CTF_FINISHER_TITLE}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <a href={shareUrl} target="_blank" rel="noopener noreferrer" className="rounded border border-sky-400/60 px-3 py-2 text-xs text-sky-300 hover:bg-sky-400/10">
            𝕏 で発見をシェア
          </a>
          <Link href="/" className="rounded border border-emerald-400/60 px-3 py-2 text-xs hover:bg-emerald-400/10">
            ← ホームへ戻る
          </Link>
        </div>
      </div>
    </main>
  );
}

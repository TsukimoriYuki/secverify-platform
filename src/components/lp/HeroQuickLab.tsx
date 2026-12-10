"use client";

import { useState } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";

/**
 * 20 秒即体験：価格改ざん攻撃と防御（Break → Fix → Verify）。
 * すべてブラウザ内の擬似サーバーで完結する（通信なし・データ読み込みなし）。初期バンドルを増やさないよう単体で完結させる。
 */
const REAL_PRICE = 9800;

const VULN_LINE = "const total = req.body.price; // クライアント送信値を信頼";
const FIX_LINES = [
  "const item = await db.items.findUnique({ where: { id: req.body.itemId } });",
  "const total = item.price; // DB正規価格を参照",
  'if (req.body.price !== total) return res.status(400).json({ error: "price mismatch" });',
];

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

interface Resp {
  status: number;
  label: string;
  body: string;
  kind: "exploit" | "normal" | "blocked" | "bad";
}

function vulnerableServer(price: number): Resp {
  if (!Number.isFinite(price) || price < 0) {
    return { status: 400, label: "Bad Request", body: '{ "error": "invalid price" }', kind: "bad" };
  }
  return {
    status: 200,
    label: "OK",
    body: `{ "ok": true, "charged": ${price} }`,
    kind: price < REAL_PRICE ? "exploit" : "normal",
  };
}

function patchedServer(price: number): Resp {
  if (price !== REAL_PRICE) {
    return { status: 400, label: "Bad Request", body: '{ "error": "price mismatch" }', kind: "blocked" };
  }
  return { status: 200, label: "OK", body: `{ "ok": true, "charged": ${REAL_PRICE} }`, kind: "normal" };
}

export function HeroQuickLab() {
  const [priceText, setPriceText] = useState(String(REAL_PRICE));
  const [resp, setResp] = useState<Resp | null>(null);
  const [exploited, setExploited] = useState(false);
  const [patched, setPatched] = useState(false);
  const [verified, setVerified] = useState<Resp | null>(null);

  const price = Number(priceText.trim() === "" ? NaN : priceText);
  const tampering = Number.isFinite(price) && price < REAL_PRICE;

  const [recon, setRecon] = useState(false);

  const send = () => {
    setRecon(price === -1337);
    const r = patched ? patchedServer(price) : vulnerableServer(price);
    setResp(r);
    if (r.kind === "exploit") setExploited(true);
  };

  const switchToDefense = () => {
    if (!exploited) return;
    const attackedPrice = Number.isFinite(price) && price < REAL_PRICE ? price : 1;
    setPatched(true);
    setPriceText(String(attackedPrice));
    const r = patchedServer(attackedPrice);
    setResp(r);
    setVerified(r);
  };

  const reset = () => {
    setPriceText(String(REAL_PRICE));
    setResp(null);
    setExploited(false);
    setPatched(false);
    setVerified(null);
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-sv-1 overflow-hidden">
      <div className="px-4 sm:px-6 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-semibold text-zinc-50">⚡ 20秒即体験：価格改ざん攻撃と防御（Break → Fix → Verify）</h2>
        <span className="font-mono text-[11px] text-zinc-500">登録不要 · ブラウザ内で完結</span>
      </div>

      <div className="grid lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        {/* Step 1: 攻撃 */}
        <div className="p-4 sm:p-6 space-y-3 min-w-0">
          <p className="text-xs font-semibold text-orange-300">Step 1　攻撃（Break）</p>
          <div className="rounded-lg border border-white/10 bg-sv-0 font-mono text-[12.5px] leading-6 p-3 overflow-x-auto dark-scroll">
            <div className="text-zinc-400">POST /api/checkout HTTP/1.1</div>
            <div className="text-zinc-500">Content-Type: application/json</div>
            <div className="mt-2 text-zinc-300 whitespace-pre">
              {"{ "}
              <span className="text-sky-300">&quot;itemId&quot;</span>: <span className="text-emerald-300">&quot;pro-plan&quot;</span>,{" "}
              <span className="text-sky-300">&quot;price&quot;</span>:{" "}
              <input
                aria-label="price（編集できます）"
                inputMode="numeric"
                value={priceText}
                onChange={(e) => setPriceText(e.target.value.replace(/[^0-9.-]/g, "").slice(0, 7))}
                className={`w-20 px-1.5 py-0.5 rounded border bg-sv-2 text-amber-300 outline-none focus:border-cyan-400 ${
                  tampering ? "border-orange-400" : "border-white/15"
                }`}
              />
              {" }"}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 min-h-7">
            <button
              type="button"
              onClick={() => setPriceText("1")}
              className="h-7 px-2.5 rounded-full border border-cyan-400/40 text-[11.5px] text-cyan-300 hover:bg-cyan-400/10 cursor-pointer transition-colors"
            >
              ¥1 に書き換える
            </button>
            {tampering && (
              <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 border border-orange-400/30">
                ← {yen(REAL_PRICE)} から {yen(price)} に改ざん中
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={send}
            className="h-10 px-4 rounded-md bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-400 hover:to-red-400 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            🔥 攻撃リクエスト送信（Send Exploit）
          </button>

          <div aria-live="polite" className="space-y-2">
            {recon && (
              <div role="alert" data-recon-anomaly className="rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/10 px-3 py-2 text-sm space-y-2">
                <p className="font-semibold text-fuchsia-300">🕵️ RECON ANOMALY DETECTED — 負の価格境界（-1337）を突きました</p>
                <Link href="/shadow-lab" prefetch={false} data-shadow-link className="inline-flex h-8 items-center rounded-md border border-fuchsia-400/50 px-3 text-xs font-semibold text-fuchsia-200 hover:bg-fuchsia-400/10">
                  ▶ 秘密の扉を開ける
                </Link>
              </div>
            )}
            {resp && (
              <div className="rounded-lg border border-white/10 bg-sv-0 p-3 font-mono text-[12px]">
                <div className={resp.status === 200 ? "text-emerald-300" : "text-red-300"}>
                  HTTP/1.1 {resp.status} {resp.label}
                </div>
                <div className="text-zinc-400 mt-1">{resp.body}</div>
              </div>
            )}
            {resp?.kind === "exploit" && (
              <div role="alert" className="rounded-lg border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300">
                ⚠ EXPLOIT SUCCESS! {yen(REAL_PRICE)}の商品を {yen(price)} で決済突破！
              </div>
            )}
          </div>
        </div>

        {/* Step 2: 防御 */}
        <div className="p-4 sm:p-6 space-y-3 min-w-0">
          <p className="text-xs font-semibold text-emerald-300">Step 2　防御（Fix → Verify）</p>
          <div className="rounded-lg border border-white/10 bg-sv-0 font-mono text-[12px] leading-6 py-2 overflow-x-auto dark-scroll">
            <div className="px-3 text-zinc-500">{"// app/api/checkout/route.ts"}</div>
            {!patched ? (
              <>
                <div className="px-3 whitespace-pre bg-red-500/15 text-red-300">- {VULN_LINE}</div>
                {FIX_LINES.map((l) => (
                  <div key={l} className="px-3 whitespace-pre bg-emerald-500/15 text-emerald-300">
                    + {l}
                  </div>
                ))}
              </>
            ) : (
              <>
                <div className="px-3 whitespace-pre text-zinc-300">  {FIX_LINES[0]}</div>
                <div className="px-3 whitespace-pre text-zinc-300">  {FIX_LINES[1]}</div>
                <div className="px-3 whitespace-pre text-zinc-300">  {FIX_LINES[2]}</div>
                <div className="px-3 text-emerald-400">{"// ✓ 安全な実装に切り替え済み"}</div>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={switchToDefense}
            disabled={!exploited || patched}
            className="h-10 px-4 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/25 disabled:text-emerald-200/50 disabled:cursor-not-allowed text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            🛡 防御コードに切り替えて再攻撃
          </button>
          {!exploited && <p className="text-[11.5px] text-zinc-500">まず左で攻撃を成功させると、再攻撃ボタンが有効になります。</p>}

          <div aria-live="polite" className="space-y-2">
            {verified && (
              <>
                <div role="status" className="rounded-lg border border-emerald-400/50 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-300">
                  ✓ DEFENSE VERIFIED — 400 Bad Request（価格改ざんを遮断）
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  同じ改ざんリクエスト（price: {verified === resp ? price : 1}）を自動で再送し、サーバーが DB の正規価格と照合して止めたことを確認しました。
                  金額・権限などの重要な値は、クライアントからの入力を信用しないのが鉄則です。
                </p>
              </>
            )}
            {(exploited || patched || resp) && (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                リセットしてもう一度試す
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

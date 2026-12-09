"use client";

import React, { useEffect, useState } from "react";

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

function fromBase64(b64: string): string | null {
  try {
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(text: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/** 雪崩効果の見せ方: 2つのハッシュで、同じ位置の文字が一致する数を数える */
function sameChars(a: string, b: string): number {
  let n = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) n++;
  return n;
}

function randomSalt(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const inputCls =
  "h-9 px-2 rounded-md border border-slate-300 bg-[#FFFFFF] text-xs text-[#0F172A] font-mono focus:outline-none focus:border-[#2563EB]";
const darkCls =
  "p-3 rounded-md bg-[#0F172A] text-slate-200 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all";

export function CryptoLab() {
  const [text, setText] = useState<string>("password123");
  const [hash, setHash] = useState<string>("");
  const [hashAlt, setHashAlt] = useState<string>("");
  // 学習画面はクリック後にクライアントだけで描画されるため、初期値でブラウザの乱数を使える
  const [saltA, setSaltA] = useState<string>(randomSalt);
  const [saltB, setSaltB] = useState<string>(randomSalt);
  const [saltedA, setSaltedA] = useState<string>("");
  const [saltedB, setSaltedB] = useState<string>("");

  const altText = text.length > 0 ? text.slice(0, -1) + (text.endsWith("4") ? "5" : "4") : "a";

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [h1, h2] = await Promise.all([sha256(text), sha256(altText)]);
      if (alive) {
        setHash(h1);
        setHashAlt(h2);
      }
    })();
    return () => {
      alive = false;
    };
  }, [text, altText]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!saltA || !saltB) return;
      const [a, b] = await Promise.all([sha256(saltA + text), sha256(saltB + text)]);
      if (alive) {
        setSaltedA(a);
        setSaltedB(b);
      }
    })();
    return () => {
      alive = false;
    };
  }, [text, saltA, saltB]);

  const b64 = toBase64(text);
  const decoded = fromBase64(b64);

  return (
    <div className="space-y-8 text-xs">
      <label className="block space-y-1">
        <span className="block text-[#64748B]">試す文字列（自由に書き換えてください）</span>
        <input className={`${inputCls} w-full sm:w-80`} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      </label>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-[#0F172A]">① エンコード（Base64）— 誰でも元に戻せる</h3>
        <pre className={darkCls}>
          {`入力      : ${text}\nBase64    : ${b64}\nデコード  : ${decoded ?? "（変換できません）"}   ← 鍵なしで元どおり`}
        </pre>
        <p className="text-[#475569] leading-relaxed">鍵も秘密も使っていないので、「暗号化」ではありません。秘密を Base64 に変えても、守られたことにはなりません。</p>
      </section>

      <section className="space-y-2 border-t border-slate-200 pt-6">
        <h3 className="text-sm font-semibold text-[#0F172A]">② ハッシュ（SHA-256）— 1文字変えると全く別物</h3>
        <pre className={darkCls}>
          {`"${text}"\n  → ${hash || "計算中…"}\n\n"${altText}"（最後の1文字だけ変更）\n  → ${hashAlt || "計算中…"}`}
        </pre>
        {hash && hashAlt && (
          <p className="text-[#475569] leading-relaxed">
            64文字のうち、同じ位置で一致したのは {sameChars(hash, hashAlt)} 文字だけです（偶然の一致程度）。入力が1文字違うだけで、結果は全く別物になります。ブラウザの Web Crypto API（crypto.subtle.digest）で、実際に計算しています。
          </p>
        )}
      </section>

      <section className="space-y-2 border-t border-slate-200 pt-6">
        <h3 className="text-sm font-semibold text-[#0F172A]">③ ソルト付きハッシュ — 同じパスワードでも別の値になる</h3>
        <pre className={darkCls}>
          {`ソルトなし          : ${hash || "…"}\n\nソルトA（${saltA}）\n  → ${saltedA || "…"}\n\nソルトB（${saltB}）\n  → ${saltedB || "…"}`}
        </pre>
        <button
          type="button"
          onClick={() => {
            setSaltA(randomSalt());
            setSaltB(randomSalt());
          }}
          className="h-8 px-3 rounded-md border border-slate-200 hover:bg-[#F8FAFC] text-xs text-[#0F172A] cursor-pointer"
        >
          ソルトを引き直す
        </button>
        <p className="text-[#475569] leading-relaxed">
          ユーザーごとに別のソルトを使えば、同じパスワードの人がいても保存値が揃いません。攻撃者が、よくあるパスワードのハッシュ表をまとめて照合する手も効きにくくなります。実務では、SHA-256 を直接使うのではなく、わざと遅い bcrypt や Argon2id を使います（総当たりを遅くするため）。
        </p>
      </section>
    </div>
  );
}

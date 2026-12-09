"use client";

import React, { useEffect, useMemo, useState } from "react";

const SECRET = "demo-secret-do-not-use";

function b64urlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): string | null {
  try {
    const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

async function hmacSha256(message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  let bin = "";
  new Uint8Array(sig).forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const HEADER_JSON = JSON.stringify({ alg: "HS256", typ: "JWT" });
const PAYLOAD_JSON = JSON.stringify({ sub: "u_1024", name: "Hanako", role: "user", exp: 1893456000 }, null, 2);

interface CookieFlags {
  httpOnly: boolean;
  secure: boolean;
  sameSite: boolean;
}

const darkCls =
  "p-3 rounded-md bg-[#0F172A] font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all";

export function SessionLab() {
  const [payload, setPayload] = useState<string>(PAYLOAD_JSON);
  const [validSig, setValidSig] = useState<string>("");
  const [recomputed, setRecomputed] = useState<string>("");
  const [flags, setFlags] = useState<CookieFlags>({ httpOnly: false, secure: false, sameSite: false });

  const headerB64 = useMemo(() => b64urlEncode(HEADER_JSON), []);
  // 学習用に、Payload は「読みやすく整形した JSON」を Base64URL にする
  const payloadB64 = b64urlEncode(compact(payload));
  const originalPayloadB64 = useMemo(() => b64urlEncode(compact(PAYLOAD_JSON)), []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const original = await hmacSha256(`${headerB64}.${originalPayloadB64}`);
      if (alive) setValidSig(original);
    })();
    return () => {
      alive = false;
    };
  }, [headerB64, originalPayloadB64]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const re = await hmacSha256(`${headerB64}.${payloadB64}`);
      if (alive) setRecomputed(re);
    })();
    return () => {
      alive = false;
    };
  }, [headerB64, payloadB64]);

  const parsed = safeParse(payload);
  const verdict: "valid" | "invalid" | "broken" =
    parsed === null ? "broken" : validSig && recomputed === validSig ? "valid" : "invalid";
  const role = parsed && typeof parsed === "object" && "role" in parsed ? String((parsed as Record<string, unknown>).role) : "?";

  const toggle = (k: keyof CookieFlags) => setFlags((f) => ({ ...f, [k]: !f[k] }));

  const cookieLine = `Set-Cookie: sid=abc123; Path=/${flags.httpOnly ? "; HttpOnly" : ""}${flags.secure ? "; Secure" : ""}${flags.sameSite ? "; SameSite=Lax" : ""}`;

  return (
    <div className="space-y-8 text-xs">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#0F172A]">① JWT を分解して、書き換えてみる</h3>
        <pre className={`${darkCls} text-slate-200`}>
          <span className="text-sky-300">{headerB64}</span>
          <span className="text-slate-500">.</span>
          <span className="text-amber-300">{payloadB64}</span>
          <span className="text-slate-500">.</span>
          <span className="text-rose-300">{validSig || "…"}</span>
        </pre>
        <p className="text-[#64748B]">
          <span className="text-sky-600 font-semibold">Header</span>（形式）・<span className="text-amber-600 font-semibold">Payload</span>（中身）・
          <span className="text-rose-600 font-semibold">Signature</span>（署名）。署名は、元のトークンのまま固定してあります（攻撃者が書き換えた場面を想定）。
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-sky-700 font-semibold">Header（読めます）</div>
            <pre className={`${darkCls} text-sky-200`}>{b64urlDecode(headerB64)}</pre>
          </div>
          <label className="space-y-1 min-w-0 block">
            <span className="block text-amber-700 font-semibold">Payload（下で自由に書き換えられます）</span>
            <textarea
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              rows={6}
              spellCheck={false}
              className="w-full p-3 rounded-md bg-[#0F172A] text-amber-200 font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] resize-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPayload(PAYLOAD_JSON.replace('"role": "user"', '"role": "admin"'))}
            className="h-8 px-3 rounded-md border border-slate-300 hover:bg-[#F8FAFC] text-xs text-[#0F172A] cursor-pointer"
          >
            role を admin に書き換える
          </button>
          <button
            type="button"
            onClick={() => setPayload(PAYLOAD_JSON)}
            className="h-8 px-3 rounded-md border border-slate-200 hover:bg-[#F8FAFC] text-xs text-[#475569] cursor-pointer"
          >
            元に戻す
          </button>
        </div>

        <pre className={`${darkCls} ${verdict === "valid" ? "text-emerald-300" : "text-rose-300"}`}>
          {verdict === "broken"
            ? "サーバーの判定: BAD REQUEST（JSON として読めません）"
            : verdict === "valid"
              ? `サーバーの判定: VALID SIGNATURE → role = ${role} として処理します`
              : `サーバーの判定: INVALID SIGNATURE → 401 で拒否します\n（Payload が変わったので、署名を再計算した値が一致しません。role = ${role} は採用されません）`}
        </pre>
        <p className="text-[#475569] leading-relaxed">
          Base64URL は暗号ではないので、誰でも読めて書き換えられます。それでも成りすませないのは、サーバーが秘密鍵で署名を再計算して照合するからです。秘密鍵を持たない攻撃者は、書き換えた内容に合う署名を作れません（学習用の署名はブラウザ内で HMAC-SHA256 を実際に計算しています）。
        </p>
      </section>

      <section className="space-y-3 border-t border-slate-200 pt-6">
        <h3 className="text-sm font-semibold text-[#0F172A]">② Cookie の属性で防げること</h3>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(
            [
              ["httpOnly", "HttpOnly"],
              ["secure", "Secure"],
              ["sameSite", "SameSite=Lax"],
            ] as [keyof CookieFlags, string][]
          ).map(([k, label]) => (
            <label key={k} className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={flags[k]} onChange={() => toggle(k)} className="accent-[#2563EB]" />
              <span className="font-mono text-[#0F172A]">{label}</span>
            </label>
          ))}
        </div>
        <pre className={`${darkCls} text-slate-200`}>{cookieLine}</pre>
        <ul className="space-y-2 leading-relaxed">
          <li className={flags.httpOnly ? "text-emerald-700" : "text-rose-700"}>
            {flags.httpOnly
              ? "HttpOnly あり: JavaScript から document.cookie で読めません。XSS があっても、セッションIDを直接盗まれにくくなります。"
              : "HttpOnly なし: XSS で document.cookie を読まれ、セッションIDを盗まれるおそれがあります。"}
          </li>
          <li className={flags.secure ? "text-emerald-700" : "text-rose-700"}>
            {flags.secure
              ? "Secure あり: HTTPS の通信でだけ送られます。平文の HTTP では送信されません。"
              : "Secure なし: 平文の HTTP の通信にも付いて送られ、途中で盗み見られるおそれがあります。"}
          </li>
          <li className={flags.sameSite ? "text-emerald-700" : "text-rose-700"}>
            {flags.sameSite
              ? "SameSite=Lax あり: 他のサイトから起こされる POST などには Cookie が付きません。CSRF が成立しにくくなります。"
              : "SameSite なし（指定なし）: ブラウザの既定に依存します。他のサイトからの送信に Cookie が付くと、CSRF につながります。明示するのが確実です。"}
          </li>
        </ul>
      </section>
    </div>
  );
}

function safeParse(text: string): unknown | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function compact(text: string): string {
  const p = safeParse(text);
  return p === null ? text : JSON.stringify(p);
}

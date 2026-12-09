"use client";

import React, { useState } from "react";

/** 学習用の固定テーブル（実際の DNS 問い合わせは行わない） */
const DNS_TABLE: Record<string, string> = {
  "example.com": "93.184.216.34",
  "app.acmecorp.jp": "203.0.113.24",
  "internal.acmecorp.jp": "10.0.5.20",
  "evil.example.net": "169.254.169.254",
};

interface IpRange {
  base: string;
  bits: number;
  label: string;
  /** サーバーから取得させてはいけない（内部向け）か */
  internal: boolean;
  note: string;
}

const RANGES: IpRange[] = [
  { base: "0.0.0.0", bits: 8, label: "このネットワーク（宛先として無効）", internal: true, note: "宛先として使えない特別なアドレスです。" },
  { base: "10.0.0.0", bits: 8, label: "プライベート", internal: true, note: "社内・クラウド内部の通信用（RFC 1918）。インターネットからは届きません。" },
  { base: "100.64.0.0", bits: 10, label: "共有アドレス空間（CGNAT）", internal: true, note: "通信事業者の内部で使われる帯域です。" },
  { base: "127.0.0.0", bits: 8, label: "ループバック（自分自身）", internal: true, note: "そのサーバー自身を指します。管理画面などが待ち受けていることがあります。" },
  { base: "169.254.0.0", bits: 16, label: "リンクローカル", internal: true, note: "同じネットワーク内だけで使われる帯域。クラウドのメタデータ用アドレス 169.254.169.254 もここに含まれます。" },
  { base: "172.16.0.0", bits: 12, label: "プライベート", internal: true, note: "社内・クラウド内部の通信用（RFC 1918）。インターネットからは届きません。" },
  { base: "192.0.2.0", bits: 24, label: "文書用（TEST-NET-1）", internal: false, note: "説明用に予約された、実在しないアドレスです（RFC 5737）。" },
  { base: "192.168.0.0", bits: 16, label: "プライベート", internal: true, note: "家庭や社内のLANで使われます（RFC 1918）。インターネットからは届きません。" },
  { base: "198.51.100.0", bits: 24, label: "文書用（TEST-NET-2）", internal: false, note: "説明用に予約された、実在しないアドレスです（RFC 5737）。" },
  { base: "203.0.113.0", bits: 24, label: "文書用（TEST-NET-3）", internal: false, note: "説明用に予約された、実在しないアドレスです（RFC 5737）。" },
  { base: "224.0.0.0", bits: 4, label: "マルチキャスト", internal: false, note: "複数の宛先へ同時に送るための帯域です。" },
  { base: "240.0.0.0", bits: 4, label: "予約済み", internal: false, note: "将来のために予約された帯域です。" },
];

function toInt(ip: string): number | null {
  const m = ip.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inRange(n: number, r: IpRange): boolean {
  const base = toInt(r.base) as number;
  const mask = r.bits === 0 ? 0 : (0xffffffff << (32 - r.bits)) >>> 0;
  return (n & mask) >>> 0 === (base & mask) >>> 0;
}

interface Classification {
  label: string;
  cidr: string;
  note: string;
  tone: "global" | "internal" | "other";
}

function classify(ip: string): Classification | null {
  const n = toInt(ip);
  if (n === null) return null;
  const hit = RANGES.find((r) => inRange(n, r));
  if (!hit) {
    return {
      label: "グローバル（インターネット上の通常のアドレス）",
      cidr: "上のどの特別な範囲にも入っていません",
      note: "外部のサーバーを指します。取得先として許す場合も、許可リストで相手を限定します。",
      tone: "global",
    };
  }
  const meta = ip.trim() === "169.254.169.254" ? " クラウドのメタデータ API が置かれる、最も狙われやすいアドレスです。" : "";
  return {
    label: hit.label,
    cidr: `${hit.base}/${hit.bits}`,
    note: hit.note + meta,
    tone: hit.internal ? "internal" : "other",
  };
}

const field =
  "h-9 px-2 rounded-md border border-slate-300 bg-[#FFFFFF] text-xs text-[#0F172A] font-mono focus:outline-none focus:border-[#2563EB]";

const EXAMPLES = ["192.168.1.10", "169.254.169.254", "10.0.0.5", "93.184.216.34", "127.0.0.1"];

export function NetworkLab() {
  const [domain, setDomain] = useState<string>("app.acmecorp.jp");
  const [ip, setIp] = useState<string>("169.254.169.254");

  const resolved = DNS_TABLE[domain.trim().toLowerCase()];
  const resolvedClass = resolved ? classify(resolved) : null;
  const result = classify(ip);

  const toneClass = (t: Classification["tone"]) =>
    t === "internal" ? "text-rose-600" : t === "global" ? "text-emerald-600" : "text-slate-600";

  return (
    <div className="space-y-8 text-xs">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#0F172A]">① ドメイン名から接続までの流れ</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="block text-[#64748B]">ドメイン名</span>
            <input className={`${field} w-56`} value={domain} onChange={(e) => setDomain(e.target.value)} spellCheck={false} />
          </label>
          {Object.keys(DNS_TABLE).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDomain(d)}
              className="h-9 px-2.5 rounded-md border border-slate-200 hover:bg-[#F8FAFC] font-mono text-[11px] text-[#475569] cursor-pointer"
            >
              {d}
            </button>
          ))}
        </div>
        <ol className="space-y-1.5 text-[#0F172A]">
          <li>1. ブラウザが、自分の記憶（キャッシュ）に {domain || "…"} の番号があるか調べる → なし</li>
          <li>2. DNS リゾルバ（ISP や社内の電話帳係）に「{domain || "…"} の IP は？」と聞く</li>
          <li>3. リゾルバが、ルート → トップレベル（.com / .jp）→ 権威 DNS の順にたどって、持ち主に聞く</li>
          {resolved ? (
            <>
              <li>
                4. 権威 DNS が答える → <span className="font-mono font-semibold">{resolved}</span>
              </li>
              <li>5. ブラウザが {resolved} の 443 番ポートへ TCP 接続（SYN → SYN-ACK → ACK）し、そのあと HTTPS の会話を始める</li>
            </>
          ) : (
            <li className="text-amber-700">4. 権威 DNS が「その名前は存在しません」（NXDOMAIN）と答えたので、接続は始まりません</li>
          )}
        </ol>
        {resolvedClass && (
          <p className="leading-relaxed">
            この IP は{" "}
            <span className={`font-semibold ${toneClass(resolvedClass.tone)}`}>{resolvedClass.label}</span>
            です。
            {resolvedClass.tone === "internal" && " ドメイン名が内部アドレスを指していることもあるため、「名前」だけを見て安全と判断してはいけません。"}
          </p>
        )}
        <p className="text-[#64748B]">学習用の固定テーブルです。実際の DNS への問い合わせは行いません。</p>
      </section>

      <section className="space-y-3 border-t border-slate-200 pt-6">
        <h3 className="text-sm font-semibold text-[#0F172A]">② IP アドレスの種類を判定する</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="block text-[#64748B]">IPv4 アドレス</span>
            <input className={`${field} w-44`} value={ip} onChange={(e) => setIp(e.target.value)} spellCheck={false} />
          </label>
          {EXAMPLES.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setIp(e)}
              className="h-9 px-2.5 rounded-md border border-slate-200 hover:bg-[#F8FAFC] font-mono text-[11px] text-[#475569] cursor-pointer"
            >
              {e}
            </button>
          ))}
        </div>
        {result ? (
          <div className="rounded-md bg-[#0F172A] p-3 font-mono text-[11px] text-slate-200 space-y-1">
            <div>
              分類　: <span className={result.tone === "internal" ? "text-rose-300" : result.tone === "global" ? "text-emerald-300" : "text-slate-300"}>{result.label}</span>
            </div>
            <div>範囲　: {result.cidr}</div>
            <div className="text-slate-400 whitespace-pre-wrap">{result.note}</div>
          </div>
        ) : (
          <p className="text-rose-600">IPv4 の形式（例: 192.168.1.10）で入力してください。</p>
        )}
        {result?.tone === "internal" && (
          <p className="text-[#0F172A] leading-relaxed">
            サーバーが「利用者に指定されたURL」を取得する機能では、こうした内部向けのアドレスを取得先にさせないことが、SSRF 対策の出発点です。
          </p>
        )}
      </section>
    </div>
  );
}

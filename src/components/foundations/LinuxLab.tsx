"use client";

import React, { useMemo, useState } from "react";

interface LogLine {
  ip: string;
  time: string;
  method: string;
  path: string;
  status: number;
  size: number;
  ua: string;
  /** 攻撃の予兆か（学習用の答え） */
  suspicious: boolean;
}

const LOG: LogLine[] = [
  { ip: "203.0.113.10", time: "10/Dec/2026:09:12:03 +0900", method: "GET", path: "/", status: 200, size: 5120, ua: "Mozilla/5.0", suspicious: false },
  { ip: "203.0.113.10", time: "10/Dec/2026:09:12:04 +0900", method: "GET", path: "/static/app.js", status: 200, size: 48211, ua: "Mozilla/5.0", suspicious: false },
  { ip: "203.0.113.55", time: "10/Dec/2026:09:13:20 +0900", method: "POST", path: "/login", status: 200, size: 312, ua: "Mozilla/5.0", suspicious: false },
  { ip: "198.51.100.47", time: "10/Dec/2026:09:14:01 +0900", method: "GET", path: "/admin", status: 404, size: 153, ua: "python-requests/2.31", suspicious: true },
  { ip: "198.51.100.47", time: "10/Dec/2026:09:14:01 +0900", method: "GET", path: "/.env", status: 404, size: 153, ua: "python-requests/2.31", suspicious: true },
  { ip: "198.51.100.47", time: "10/Dec/2026:09:14:02 +0900", method: "GET", path: "/wp-login.php", status: 404, size: 153, ua: "python-requests/2.31", suspicious: true },
  { ip: "198.51.100.47", time: "10/Dec/2026:09:14:03 +0900", method: "GET", path: "/../../etc/passwd", status: 400, size: 150, ua: "python-requests/2.31", suspicious: true },
  { ip: "203.0.113.77", time: "10/Dec/2026:09:15:11 +0900", method: "GET", path: "/api/orders", status: 200, size: 2210, ua: "Mozilla/5.0", suspicious: false },
  { ip: "198.51.100.47", time: "10/Dec/2026:09:15:40 +0900", method: "POST", path: "/login", status: 401, size: 90, ua: "python-requests/2.31", suspicious: true },
  { ip: "198.51.100.47", time: "10/Dec/2026:09:15:41 +0900", method: "POST", path: "/login", status: 401, size: 90, ua: "python-requests/2.31", suspicious: true },
  { ip: "203.0.113.10", time: "10/Dec/2026:09:16:02 +0900", method: "GET", path: "/api/orders/42", status: 200, size: 640, ua: "Mozilla/5.0", suspicious: false },
  { ip: "203.0.113.90", time: "10/Dec/2026:09:17:45 +0900", method: "GET", path: "/favicon.ico", status: 404, size: 153, ua: "Mozilla/5.0", suspicious: false },
];

function formatLine(l: LogLine): string {
  return `${l.ip} - - [${l.time}] "${l.method} ${l.path} HTTP/1.1" ${l.status} ${l.size} "-" "${l.ua}"`;
}

type Mode = "600" | "644" | "755" | "777";

const MODES: Record<Mode, { bits: string; note: string; verdict: string; safeForKey: boolean }> = {
  "600": {
    bits: "rw-------",
    note: "所有者だけが読み書きできます。",
    verdict: "秘密鍵に必須の設定です。SSH もこの設定（または 400）を要求します。",
    safeForKey: true,
  },
  "644": {
    bits: "rw-r--r--",
    note: "所有者は読み書き、グループとその他は読み取りができます。",
    verdict: "公開しても困らないファイル（HTML など）向け。秘密鍵だと、他のユーザーに読み取られます。",
    safeForKey: false,
  },
  "755": {
    bits: "rwxr-xr-x",
    note: "所有者は全部、グループとその他は読み取りと実行ができます。",
    verdict: "コマンドやディレクトリ向け。秘密鍵では、全員が読めてしまうので不適切です。",
    safeForKey: false,
  },
  "777": {
    bits: "rwxrwxrwx",
    note: "全員が読み書きと実行をできます。",
    verdict: "避けるべき設定です。誰でも内容を書き換えられるので、侵入後の足がかりにされます。",
    safeForKey: false,
  },
};

const STATUS_FILTERS = ["すべて", "200", "400", "401", "404"];
const darkCls = "rounded-md bg-[#0F172A] p-3 font-mono text-[11px] leading-relaxed overflow-x-auto code-scroll";

export function LinuxLab() {
  const [status, setStatus] = useState<string>("すべて");
  const [query, setQuery] = useState<string>("");
  const [mode, setMode] = useState<Mode>("600");

  const filtered = useMemo(
    () =>
      LOG.filter((l) => (status === "すべて" ? true : String(l.status) === status)).filter((l) =>
        query.trim() ? formatLine(l).toLowerCase().includes(query.trim().toLowerCase()) : true
      ),
    [status, query]
  );

  const m = MODES[mode];
  const rwx = (s: string) => ({
    r: s[0] === "r",
    w: s[1] === "w",
    x: s[2] === "x",
  });
  const groups = [
    { name: "所有者", perm: rwx(m.bits.slice(0, 3)) },
    { name: "グループ", perm: rwx(m.bits.slice(3, 6)) },
    { name: "その他", perm: rwx(m.bits.slice(6, 9)) },
  ];

  return (
    <div className="space-y-8 text-xs">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#0F172A]">① アクセスログから「攻撃の予兆」を探す</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="block text-[#64748B]">ステータスで絞り込み</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-9 px-2 rounded-md border border-slate-300 bg-[#FFFFFF] text-xs text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
            >
              {STATUS_FILTERS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-[#64748B]">文字列で検索（IP・パス・UA）</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="例: 198.51.100.47"
              spellCheck={false}
              className="h-9 w-56 px-2 rounded-md border border-slate-300 bg-[#FFFFFF] text-xs text-[#0F172A] font-mono focus:outline-none focus:border-[#2563EB]"
            />
          </label>
          <span className="text-[#64748B] pb-2">
            {filtered.length} / {LOG.length} 行
          </span>
        </div>
        <pre className={`${darkCls} text-slate-200`}>
          {filtered.length === 0 ? (
            <span className="text-slate-500">一致する行がありません</span>
          ) : (
            filtered.map((l, i) => (
              <div key={i} className="whitespace-pre">
                {formatLine(l)}
              </div>
            ))
          )}
        </pre>
        <p className="text-[#475569] leading-relaxed">
          ステータスを「404」にして、同じ IP（198.51.100.47）が短い間に /admin・/.env・/wp-login.php を次々と試している様子を探してみましょう。存在しない場所を端から探すのは、攻撃の準備（偵察）の典型的な形です。続けて、/../../etc/passwd のような「上のフォルダへ抜けるパス」や、同じ IP からの連続したログイン失敗（401）も、予兆として読みます。
        </p>
      </section>

      <section className="space-y-3 border-t border-slate-200 pt-6">
        <h3 className="text-sm font-semibold text-[#0F172A]">② ファイル権限（chmod）を切り替える</h3>
        <div className="flex flex-wrap gap-2" role="group" aria-label="chmod の値">
          {(Object.keys(MODES) as Mode[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={mode === k}
              onClick={() => setMode(k)}
              className={`h-8 px-3 rounded-md border font-mono text-xs cursor-pointer ${
                mode === k ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]" : "border-slate-300 hover:bg-[#F8FAFC] text-[#0F172A]"
              }`}
            >
              chmod {k}
            </button>
          ))}
        </div>
        <pre className={`${darkCls} text-slate-200`}>{`$ chmod ${mode} ~/.ssh/id_ed25519\n$ ls -l ~/.ssh/id_ed25519\n-${m.bits}  1 deploy deploy  411 Dec 10 09:00 id_ed25519`}</pre>
        <div className="grid grid-cols-3 gap-2">
          {groups.map((g) => (
            <div key={g.name} className="space-y-1 border-t border-slate-200 pt-2">
              <div className="text-[#64748B]">{g.name}</div>
              <div className="font-mono text-[#0F172A]">
                <span className={g.perm.r ? "" : "text-slate-300"}>読</span>{" "}
                <span className={g.perm.w ? "" : "text-slate-300"}>書</span>{" "}
                <span className={g.perm.x ? "" : "text-slate-300"}>実行</span>
              </div>
            </div>
          ))}
        </div>
        <p className="text-[#475569] leading-relaxed">{m.note}</p>
        <p className={`leading-relaxed font-medium ${m.safeForKey ? "text-emerald-700" : "text-rose-700"}`}>{m.verdict}</p>
        <p className="text-[#64748B]">数字は、読み取り=4、書き込み=2、実行=1 を足して、所有者・グループ・その他の順に並べたものです（600 = 4+2 / 0 / 0）。</p>
      </section>
    </div>
  );
}

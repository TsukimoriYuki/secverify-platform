import React from "react";
import { FoundationDef } from "@/data/foundationData";

const STROKE = "#CBD5E1";
const INK = "#0F172A";
const SUB = "#475569";
const ACCENT = "#2563EB";

function Box({ x, y, w, h = 44, label, sub }: { x: number; y: number; w: number; h?: number; label: string; sub?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill="#FFFFFF" stroke={STROKE} />
      <text x={x + w / 2} y={y + (sub ? 19 : h / 2 + 4)} textAnchor="middle" fontSize="12" fontWeight="600" fill={INK}>
        {label}
      </text>
      {sub && (
        <text x={x + w / 2} y={y + 34} textAnchor="middle" fontSize="10.5" fill={SUB}>
          {sub}
        </text>
      )}
    </g>
  );
}

function Arrow({ x1, x2, y, label, back = false }: { x1: number; x2: number; y: number; label?: string; back?: boolean }) {
  const tip = back ? x1 : x2;
  const dir = back ? 1 : -1;
  return (
    <g>
      <line x1={x1} y1={y} x2={x2} y2={y} stroke={ACCENT} strokeWidth="1.5" />
      <path d={`M ${tip} ${y} l ${dir * 7} -4 l 0 8 z`} fill={ACCENT} />
      {label && (
        <text x={(x1 + x2) / 2} y={y - 6} textAnchor="middle" fontSize="10.5" fill={SUB}>
          {label}
        </text>
      )}
    </g>
  );
}

function HttpDiagram() {
  return (
    <>
      <Box x={20} y={38} w={110} label="ブラウザ" />
      <Box x={510} y={38} w={110} label="サーバー" />
      <Arrow x1={136} x2={504} y={52} label="リクエスト：GET /api/orders（誰として？）" />
      <Arrow x1={136} x2={504} y={84} back label="レスポンス：200 OK ＋ 中身" />
    </>
  );
}

function DnsDiagram() {
  return (
    <>
      <Box x={10} y={36} w={100} label="ブラウザ" />
      <Box x={170} y={36} w={110} label="DNSリゾルバ" />
      <Box x={340} y={36} w={110} label="権威DNS" />
      <Box x={520} y={36} w={110} label="Webサーバー" sub="203.0.113.24" />
      <Arrow x1={114} x2={166} y={50} />
      <Arrow x1={284} x2={336} y={50} />
      <text x={230} y={96} textAnchor="middle" fontSize="10.5" fill={SUB}>① 名前の持ち主を探す</text>
      <text x={395} y={110} textAnchor="middle" fontSize="10.5" fill={SUB}>② IPアドレスが返る</text>
      <Arrow x1={110} x2={516} y={20} label="③ そのIPへ TCP 接続（443番ポート）" />
    </>
  );
}

function CryptoDiagram() {
  const cols = [
    { x: 10, t: "エンコード", s: "Base64 など", r: "誰でも元に戻せる" },
    { x: 220, t: "暗号化", s: "AES など", r: "鍵を持つ人だけ戻せる" },
    { x: 430, t: "ハッシュ", s: "SHA-256 など", r: "元に戻せない（一方向）" },
  ];
  return (
    <>
      {cols.map((c) => (
        <g key={c.t}>
          <Box x={c.x} y={22} w={200} h={52} label={c.t} sub={c.s} />
          <text x={c.x + 100} y={96} textAnchor="middle" fontSize="11" fill={SUB}>
            {c.r}
          </text>
        </g>
      ))}
    </>
  );
}

function SessionDiagram() {
  return (
    <>
      <Box x={10} y={38} w={150} label="ブラウザ" sub="会員証（Cookie / JWT）" />
      <Box x={470} y={38} w={160} label="サーバー" sub="署名を検証して本人確認" />
      <Arrow x1={166} x2={464} y={52} label="毎回のリクエストに会員証を添える" />
      <text x={315} y={96} textAnchor="middle" fontSize="10.5" fill={SUB}>
        JWT ＝ Header . Payload . Signature（Payload は読めるが、改ざんは署名で見破る）
      </text>
    </>
  );
}

function LinuxDiagram() {
  const groups = [
    { x: 150, t: "所有者", v: "rw-" },
    { x: 290, t: "グループ", v: "---" },
    { x: 430, t: "その他", v: "---" },
  ];
  return (
    <>
      <text x={20} y={64} fontSize="14" fontFamily="monospace" fontWeight="600" fill={INK}>
        -
      </text>
      <text x={40} y={64} fontSize="12" fill={SUB}>
        id_ed25519
      </text>
      {groups.map((g) => (
        <g key={g.t}>
          <rect x={g.x} y={40} width={120} height={36} rx={6} fill="#FFFFFF" stroke={STROKE} />
          <text x={g.x + 60} y={64} textAnchor="middle" fontSize="15" fontFamily="monospace" fontWeight="600" fill={INK}>
            {g.v}
          </text>
          <text x={g.x + 60} y={94} textAnchor="middle" fontSize="11" fill={SUB}>
            {g.t}
          </text>
        </g>
      ))}
      <text x={550} y={64} fontSize="14" fontFamily="monospace" fontWeight="600" fill={ACCENT}>
        = 600
      </text>
    </>
  );
}

export function FoundationDiagram({ kind, title }: { kind: FoundationDef["diagram"]; title: string }) {
  return (
    <svg viewBox="0 0 640 120" className="w-full h-auto" role="img" aria-label={`${title}の図解`}>
      {kind === "http" && <HttpDiagram />}
      {kind === "dns" && <DnsDiagram />}
      {kind === "crypto" && <CryptoDiagram />}
      {kind === "session" && <SessionDiagram />}
      {kind === "linux" && <LinuxDiagram />}
    </svg>
  );
}

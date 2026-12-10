/**
 * パケット解析ラボ（/pcap-lab）の疑似キャプチャ。/pcap-lab ルートだけが読み込む（`/` の初期ロードには入らない）。
 * 実在の攻撃ではなく、学習用に作った架空のトラフィック。外部 IP は文書用アドレス（RFC 5737）を使う。
 * 各パケットは、Ethernet / IPv4 / TCP・UDP・ICMP / アプリ層の「本物のバイト列」を組み立てて作る（チェックサムも計算）。
 */

import type { Hint3 } from "@/components/common/ProgressiveHint";

export type PcapProto = "TCP" | "HTTP" | "DNS" | "TLS" | "ICMP";
export interface TreeNode {
  text: string;
  /** このフィールドを「フィルタとして適用」したときの式 */
  filter?: string;
  children?: TreeNode[];
}
export interface PcapLayer {
  key: "frame" | "eth" | "ip" | "tcp" | "udp" | "icmp" | "http" | "dns" | "tls" | "data";
  title: string;
  /** フレーム内のバイト範囲 [start, end) */
  range: [number, number];
  nodes: TreeNode[];
}
export type FieldVal = string | number;
export interface Packet {
  no: number;
  time: number;
  srcIp: string;
  srcPort: number | null;
  dstIp: string;
  dstPort: number | null;
  protocol: PcapProto;
  length: number;
  info: string;
  /** TCP ストリーム番号（tcp.stream）。TCP 以外は null */
  streamId: number | null;
  layers: PcapLayer[];
  /** アプリ層ペイロードの ASCII（制御文字は . に置換しない生テキスト。暗号化・バイナリは空） */
  payloadText: string;
  rawHex: string;
  /** ディスプレイフィルタ用のフィールド値（複数値は配列） */
  fields: Record<string, FieldVal[]>;
}

/** シナリオの答え（検証スクリプトと判定で使う） */
export const PCAP_ANSWERS = {
  victimIp: "10.20.4.15",
  adminServer: "10.20.4.20",
  scannerIp: "203.0.113.99",
  adminUser: "admin",
  adminPass: "Summer2026!",
  session: "8f2c1e77a9d04b3e",
  stolenFile: "orion_payroll_2026.csv",
  codename: "ORION-7",
  tunnelDomain: "exf.cdn-telemetry.example",
  secret: "VAULT=ZEBRA-7731-QX",
  secretCode: "ZEBRA-7731-QX",
  c2Ip: "198.51.100.66",
  c2Port: 4444,
  c2: "198.51.100.66:4444",
  firstAction: "isolate",
} as const;

const V = PCAP_ANSWERS.victimIp;
const SRV = PCAP_ANSWERS.adminServer;
const WS2 = "10.20.4.30";
const DNSV = "10.20.0.53";
const GWIP = "10.20.0.1";
const SCAN = PCAP_ANSWERS.scannerIp;
const C2 = PCAP_ANSWERS.c2Ip;
const GOOG = "142.250.196.100";
const TUN_NS = "198.51.100.53";

/* ---------------- バイト列ヘルパ ---------------- */
const enc = (s: string): number[] => Array.from(s, (c) => c.charCodeAt(0) & 0xff);
const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const ipb = (ip: string) => ip.split(".").map(Number);
const hex2 = (n: number) => n.toString(16).padStart(2, "0");
const hex4 = (n: number) => "0x" + n.toString(16).padStart(4, "0");
const macb = (m: string) => m.split(":").map((x) => parseInt(x, 16));
function csum(bytes: number[]): number {
  let s = 0;
  for (let i = 0; i < bytes.length; i += 2) s += (bytes[i] << 8) + (bytes[i + 1] ?? 0);
  while (s >>> 16) s = (s & 0xffff) + (s >>> 16);
  return ~s & 0xffff;
}
let seed = 20261211;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) >>> 0;
  return seed;
};
const rndBytes = (n: number) => Array.from({ length: n }, () => (rnd() >>> 16) & 255);

const MAC: Record<string, string> = {
  "10.20.4.15": "3c:52:82:4a:0f:15",
  "10.20.4.20": "00:50:56:a3:4e:20",
  "10.20.4.30": "3c:52:82:4a:0f:30",
  "10.20.0.53": "00:50:56:a3:00:53",
  "10.20.0.1": "00:1b:17:00:01:01",
};
const GW_MAC = MAC[GWIP];
const macOf = (ip: string) => (Object.prototype.hasOwnProperty.call(MAC, ip) ? MAC[ip] : GW_MAC);
const TTL: Record<string, number> = { [V]: 128, [WS2]: 128, [SRV]: 64, [DNSV]: 64, [GWIP]: 255, [SCAN]: 49, [C2]: 51, [GOOG]: 118 };

/* ---------------- 入力仕様 ---------------- */
interface DnsSpec {
  id: number;
  qname: string;
  response: boolean;
  answer?: string;
}
interface Spec {
  t: number;
  src: string;
  dst: string;
  tcp?: { sport: number; dport: number; flags: string; payload?: string; win?: number };
  udp?: { sport: number; dport: number; dns: DnsSpec };
  icmp?: { type: 0 | 8; id: number; seq: number };
  tls?: "client_hello" | "server_hello" | "appdata";
  sni?: string;
}

const FLAG_BITS: Record<string, number> = { FIN: 1, SYN: 2, RST: 4, PSH: 8, ACK: 16 };

function tlsBytes(kind: NonNullable<Spec["tls"]>, sni?: string): number[] {
  if (kind === "client_hello") {
    const name = enc(sni ?? "");
    const sniExt = [0, 0, ...u16(name.length + 5), ...u16(name.length + 3), 0, ...u16(name.length), ...name];
    const body = [3, 3, ...rndBytes(32), 0, ...u16(2), 0x13, 0x01, 1, 0, ...u16(sniExt.length), ...sniExt];
    const hs = [1, 0, ...u16(body.length), ...body];
    return [0x16, 3, 1, ...u16(hs.length), ...hs];
  }
  if (kind === "server_hello") {
    const body = [3, 3, ...rndBytes(32), 0, 0x13, 0x01, 0, ...u16(6), 0, 0x2b, 0, 2, 3, 4];
    const hs = [2, 0, ...u16(body.length), ...body];
    return [0x16, 3, 3, ...u16(hs.length), ...hs];
  }
  return [0x17, 3, 3, ...u16(96), ...rndBytes(96)];
}

function dnsBytes(d: DnsSpec): number[] {
  const flags = d.response ? 0x8180 : 0x0100;
  const an = d.response && d.answer ? 1 : 0;
  const qname = [...d.qname.split(".").flatMap((l) => [l.length, ...enc(l)]), 0];
  const out = [...u16(d.id), ...u16(flags), 0, 1, 0, an, 0, 0, 0, 0, ...qname, 0, 1, 0, 1];
  if (an && d.answer) out.push(0xc0, 0x0c, 0, 1, 0, 1, ...u32(60), 0, 4, ...ipb(d.answer));
  return out;
}

const PING_DATA = "abcdefghijklmnopqrstuvwabcdefghi";

/* ---------------- シナリオ ---------------- */
function specs(): Spec[] {
  const S: Spec[] = [];
  // 正常：ゲートウェイへの ping
  S.push({ t: 0.0, src: V, dst: GWIP, icmp: { type: 8, id: 1, seq: 41 } }, { t: 0.000412, src: GWIP, dst: V, icmp: { type: 0, id: 1, seq: 41 } });
  // 正常：DNS → HTTPS（暗号化されていて中身は読めない）
  S.push(
    { t: 0.51233, src: V, dst: DNSV, udp: { sport: 52011, dport: 53, dns: { id: 0x1a2b, qname: "www.google.com", response: false } } },
    { t: 0.530118, src: DNSV, dst: V, udp: { sport: 53, dport: 52011, dns: { id: 0x1a2b, qname: "www.google.com", response: true, answer: GOOG } } },
    { t: 0.561204, src: V, dst: GOOG, tcp: { sport: 51200, dport: 443, flags: "PSH,ACK" }, tls: "client_hello", sni: "www.google.com" },
    { t: 0.590877, src: GOOG, dst: V, tcp: { sport: 443, dport: 51200, flags: "PSH,ACK" }, tls: "server_hello" },
    { t: 0.640552, src: V, dst: GOOG, tcp: { sport: 51200, dport: 443, flags: "PSH,ACK" }, tls: "appdata" },
  );
  // 正常（デコイ）：監視用の社内 API（平文だが認証情報なし）
  S.push(
    { t: 1.204031, src: WS2, dst: SRV, tcp: { sport: 50110, dport: 8080, flags: "PSH,ACK", payload: "GET /api/health HTTP/1.1\r\nHost: 10.20.4.20:8080\r\nUser-Agent: corp-monitor/2.3\r\nAccept: application/json\r\n\r\n" } },
    { t: 1.209877, src: SRV, dst: WS2, tcp: { sport: 8080, dport: 50110, flags: "PSH,ACK", payload: 'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 15\r\n\r\n{"status":"ok"}' } },
  );
  // 攻撃：SYN スキャン（外部 → 管理サーバー）
  [21, 22, 23, 80, 443, 445, 3389, 8080].forEach((p, i) => {
    const t = 2.0 + i * 0.0153;
    const open = p === 22 || p === 8080;
    S.push({ t, src: SCAN, dst: SRV, tcp: { sport: 41234, dport: p, flags: "SYN", win: 1024 } });
    S.push({ t: t + 0.000402, src: SRV, dst: SCAN, tcp: { sport: p, dport: 41234, flags: open ? "SYN,ACK" : "RST,ACK", win: open ? 64240 : 0 } });
    if (open) S.push({ t: t + 0.000731, src: SCAN, dst: SRV, tcp: { sport: 41234, dport: p, flags: "RST", win: 0 } });
  });
  // 攻撃の前提：社員が、平文 HTTP の管理画面に Basic 認証でログイン
  const basic = btoa(`${PCAP_ANSWERS.adminUser}:${PCAP_ANSWERS.adminPass}`);
  S.push(
    { t: 3.101204, src: V, dst: SRV, tcp: { sport: 51544, dport: 8080, flags: "SYN" } },
    { t: 3.101533, src: SRV, dst: V, tcp: { sport: 8080, dport: 51544, flags: "SYN,ACK" } },
    { t: 3.101902, src: V, dst: SRV, tcp: { sport: 51544, dport: 8080, flags: "ACK" } },
    {
      t: 3.102217,
      src: V,
      dst: SRV,
      tcp: {
        sport: 51544,
        dport: 8080,
        flags: "PSH,ACK",
        payload: `POST /admin/login HTTP/1.1\r\nHost: 10.20.4.20:8080\r\nUser-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)\r\nAuthorization: Basic ${basic}\r\nContent-Type: application/x-www-form-urlencoded\r\nContent-Length: 27\r\n\r\nremember=1&next=%2Fadmin%2F`,
      },
    },
    { t: 3.108049, src: SRV, dst: V, tcp: { sport: 8080, dport: 51544, flags: "PSH,ACK", payload: `HTTP/1.1 302 Found\r\nLocation: /admin/\r\nSet-Cookie: ADMINSESSID=${PCAP_ANSWERS.session}; Path=/admin\r\nContent-Length: 0\r\n\r\n` } },
    { t: 3.130122, src: V, dst: SRV, tcp: { sport: 51544, dport: 8080, flags: "PSH,ACK", payload: `GET /admin/ HTTP/1.1\r\nHost: 10.20.4.20:8080\r\nCookie: ADMINSESSID=${PCAP_ANSWERS.session}\r\n\r\n` } },
    { t: 3.135004, src: SRV, dst: V, tcp: { sport: 8080, dport: 51544, flags: "PSH,ACK", payload: "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: 37\r\n\r\n<title>Corp Admin Console</title>ok\r\n" } },
  );
  // 正常（デコイ）：社内名の DNS
  S.push(
    { t: 4.002311, src: WS2, dst: DNSV, udp: { sport: 61022, dport: 53, dns: { id: 0x7c01, qname: "intranet.corp.example", response: false } } },
    { t: 4.003015, src: DNSV, dst: WS2, udp: { sport: 53, dport: 61022, dns: { id: 0x7c01, qname: "intranet.corp.example", response: true, answer: SRV } } },
  );
  // 攻撃：感染端末から C2 へのリバースシェル（端末が外へ接続する）
  const c2 = (t: number, fromVictim: boolean, flags: string, payload?: string): Spec =>
    fromVictim
      ? { t, src: V, dst: C2, tcp: { sport: 49822, dport: PCAP_ANSWERS.c2Port, flags, payload } }
      : { t, src: C2, dst: V, tcp: { sport: PCAP_ANSWERS.c2Port, dport: 49822, flags, payload } };
  S.push(
    c2(5.002104, true, "SYN"),
    c2(5.153007, false, "SYN,ACK"),
    c2(5.153311, true, "ACK"),
    c2(5.154012, true, "PSH,ACK", "[+] ws-0415 connected (uid=1001 tanaka)\n"),
    c2(6.201133, false, "PSH,ACK", "id; hostname\n"),
    c2(6.204518, true, "PSH,ACK", "uid=1001(tanaka) gid=1001(tanaka) groups=1001(tanaka),27(sudo)\nws-0415\n"),
    c2(7.012042, false, "PSH,ACK", "cat ~/finance/orion_pay"),
    c2(7.012163, false, "PSH,ACK", "roll_2026.csv | head -n 4\n"),
    c2(7.053304, true, "PSH,ACK", "employee_id,name,dept,salary,bank_account\n# codename: ORI"),
    c2(7.053412, true, "PSH,ACK", "ON-7 (CONFIDENTIAL - board only)\nE1021,Sato,Finance,9800000,****4521\n"),
    c2(7.053519, true, "PSH,ACK", "E1044,Ito,R&D,8700000,****0917\n"),
  );
  // 攻撃：DNS トンネリング（サブドメインに Hex を分割して埋め込む）
  const hex = Array.from(PCAP_ANSWERS.secret, (c) => hex2(c.charCodeAt(0))).join("");
  const chunks = [hex.slice(0, 12), hex.slice(12, 24), hex.slice(24, 34), hex.slice(34)];
  chunks.forEach((c, i) => {
    const t = 8.0 + i * 0.412;
    const qname = `${String(i + 1).padStart(4, "0")}.${c}.${PCAP_ANSWERS.tunnelDomain}`;
    const id = 0x4e10 + i;
    S.push({ t, src: V, dst: DNSV, udp: { sport: 53100 + i, dport: 53, dns: { id, qname, response: false } } });
    S.push({ t: t + 0.088, src: DNSV, dst: V, udp: { sport: 53, dport: 53100 + i, dns: { id, qname, response: true, answer: TUN_NS } } });
  });
  // 攻撃：盗んだセッション Cookie で、外部から管理画面へアクセス
  S.push(
    { t: 9.412008, src: SCAN, dst: SRV, tcp: { sport: 41890, dport: 8080, flags: "PSH,ACK", payload: `GET /admin/export?table=users HTTP/1.1\r\nHost: 10.20.4.20:8080\r\nUser-Agent: python-requests/2.32\r\nCookie: ADMINSESSID=${PCAP_ANSWERS.session}\r\n\r\n` } },
    { t: 9.418551, src: SRV, dst: SCAN, tcp: { sport: 8080, dport: 41890, flags: "PSH,ACK", payload: "HTTP/1.1 200 OK\r\nContent-Type: text/csv\r\nContent-Length: 74\r\n\r\nid,email,role\n1,admin@corp.example,admin\n2,tanaka@corp.example,staff\n" } },
  );
  return S.sort((a, b) => a.t - b.t);
}

/* ---------------- 組み立て ---------------- */
function parseHttp(text: string) {
  const [head, ...rest] = text.split("\r\n\r\n");
  const lines = head.split("\r\n");
  const first = lines[0];
  const headers: [string, string][] = lines.slice(1).map((l) => {
    const i = l.indexOf(":");
    return [l.slice(0, i), l.slice(i + 1).trim()];
  });
  return { first, headers, body: rest.join("\r\n\r\n") };
}

const flagNames = (bits: number) => ["FIN", "SYN", "RST", "PSH", "ACK"].filter((n) => bits & FLAG_BITS[n]);

export function buildCapture(): Packet[] {
  seed = 20261211;
  let ipId = 0x3a10;
  const streams = new Map<string, { id: number; client: string; c: number; s: number; cIsn: number; sIsn: number }>();
  const list = specs();
  return list.map((sp, idx) => {
    const no = idx + 1;
    const fields: Record<string, FieldVal[]> = {};
    const add = (k: string, ...v: FieldVal[]) => {
      if (!Object.prototype.hasOwnProperty.call(fields, k)) fields[k] = [];
      fields[k].push(...v);
    };
    const layers: PcapLayer[] = [];
    let l4: number[] = [];
    let app: number[] = [];
    let proto: PcapProto = "TCP";
    let info = "";
    let srcPort: number | null = null;
    let dstPort: number | null = null;
    let streamId: number | null = null;
    let payloadText = "";
    let ipProto = 6;
    const appLayers: Omit<PcapLayer, "range">[] = [];
    let l4Layer: Omit<PcapLayer, "range"> | null = null;

    if (sp.tcp) {
      const tc = sp.tcp;
      srcPort = tc.sport;
      dstPort = tc.dport;
      const a = `${sp.src}:${tc.sport}`;
      const b = `${sp.dst}:${tc.dport}`;
      const key = [a, b].sort().join("|");
      let st = streams.get(key);
      const bits = tc.flags.split(",").reduce((s, f) => s | FLAG_BITS[f.trim()], 0);
      if (!st) {
        const hs = (bits & FLAG_BITS.SYN) !== 0;
        st = { id: streams.size, client: a, c: hs ? 0 : 1, s: hs ? 0 : 1, cIsn: rnd(), sIsn: rnd() };
        streams.set(key, st);
      }
      streamId = st.id;
      if (sp.tls) app = tlsBytes(sp.tls, sp.sni);
      else if (tc.payload) app = enc(tc.payload);
      const fromClient = a === st.client;
      const rel = fromClient ? st.c : st.s;
      const relAck = bits & FLAG_BITS.ACK ? (fromClient ? st.s : st.c) : 0;
      const absSeq = ((fromClient ? st.cIsn : st.sIsn) + rel) >>> 0;
      const absAck = bits & FLAG_BITS.ACK ? ((fromClient ? st.sIsn : st.cIsn) + relAck) >>> 0 : 0;
      const adv = app.length + (bits & FLAG_BITS.SYN ? 1 : 0) + (bits & FLAG_BITS.FIN ? 1 : 0);
      if (fromClient) st.c += adv;
      else st.s += adv;
      const win = tc.win ?? (bits & FLAG_BITS.RST ? 0 : 64240);
      const hdr = [...u16(tc.sport), ...u16(tc.dport), ...u32(absSeq), ...u32(absAck), 0x50, bits, ...u16(win), 0, 0, 0, 0];
      const pseudo = [...ipb(sp.src), ...ipb(sp.dst), 0, 6, ...u16(hdr.length + app.length)];
      const ck = csum([...pseudo, ...hdr, ...app]);
      hdr[16] = ck >>> 8;
      hdr[17] = ck & 255;
      l4 = hdr;
      const fl = flagNames(bits);
      add("tcp", 1);
      add("tcp.srcport", tc.sport);
      add("tcp.dstport", tc.dport);
      add("tcp.port", tc.sport, tc.dport);
      add("tcp.stream", st.id);
      add("tcp.seq", rel);
      add("tcp.ack", relAck);
      add("tcp.len", app.length);
      add("tcp.flags", bits);
      add("tcp.window_size", win);
      for (const n of ["FIN", "SYN", "RST", "PSH", "ACK"]) add(`tcp.flags.${n === "RST" ? "reset" : n.toLowerCase()}`, bits & FLAG_BITS[n] ? 1 : 0);
      info = `${tc.sport} → ${tc.dport} [${fl.join(", ")}] Seq=${rel}${bits & FLAG_BITS.ACK ? ` Ack=${relAck}` : ""} Win=${win} Len=${app.length}`;
      const bitNode = (label: string, mask: number, name: string, pos: string): TreeNode => ({ text: `${pos.replace("X", bits & mask ? "1" : "0")} = ${label}: ${bits & mask ? "Set" : "Not set"}`, filter: `tcp.flags.${name} == ${bits & mask ? 1 : 0}` });
      l4Layer = {
        key: "tcp",
        title: `Transmission Control Protocol, Src Port: ${tc.sport}, Dst Port: ${tc.dport}, Seq: ${rel}${bits & FLAG_BITS.ACK ? `, Ack: ${relAck}` : ""}, Len: ${app.length}`,
        nodes: [
          { text: `Source Port: ${tc.sport}`, filter: `tcp.srcport == ${tc.sport}` },
          { text: `Destination Port: ${tc.dport}`, filter: `tcp.dstport == ${tc.dport}` },
          { text: `[Stream index: ${st.id}]`, filter: `tcp.stream == ${st.id}` },
          { text: `[TCP Segment Len: ${app.length}]`, filter: `tcp.len == ${app.length}` },
          { text: `Sequence Number: ${rel}    (relative sequence number)`, filter: `tcp.seq == ${rel}` },
          { text: `Sequence Number (raw): ${absSeq}` },
          { text: `Acknowledgment Number: ${relAck}    (relative ack number)`, filter: `tcp.ack == ${relAck}` },
          { text: "0101 .... = Header Length: 20 bytes (5)" },
          {
            text: `Flags: 0x${bits.toString(16).padStart(3, "0")} (${fl.join(", ")})`,
            filter: `tcp.flags == 0x${bits.toString(16).padStart(3, "0")}`,
            children: [bitNode("Acknowledgment", 16, "ack", ".... ...X ...."), bitNode("Push", 8, "psh", ".... .... X..."), bitNode("Reset", 4, "reset", ".... .... .X.."), bitNode("Syn", 2, "syn", ".... .... ..X."), bitNode("Fin", 1, "fin", ".... .... ...X")],
          },
          { text: `Window: ${win}`, filter: `tcp.window_size == ${win}` },
          { text: `Checksum: ${hex4(ck)} [correct]` },
          { text: "Urgent Pointer: 0" },
        ],
      };
      if (sp.tls) {
        proto = "TLS";
        add("tls", 1);
        add("tls.record.content_type", app[0]);
        const recName = sp.tls === "appdata" ? "Application Data Protocol: Application Data" : `Handshake Protocol: ${sp.tls === "client_hello" ? "Client Hello" : "Server Hello"}`;
        const rec: TreeNode = {
          text: `TLSv1.3 Record Layer: ${recName}`,
          children: [
            { text: `Content Type: ${sp.tls === "appdata" ? "Application Data (23)" : "Handshake (22)"}`, filter: `tls.record.content_type == ${app[0]}` },
            { text: `Version: ${sp.tls === "client_hello" ? "TLS 1.0 (0x0301)" : "TLS 1.2 (0x0303)"}` },
            { text: `Length: ${app.length - 5}` },
          ],
        };
        if (sp.tls !== "appdata") {
          const ht = sp.tls === "client_hello" ? 1 : 2;
          add("tls.handshake.type", ht);
          rec.children!.push({ text: `Handshake Type: ${ht === 1 ? "Client Hello (1)" : "Server Hello (2)"}`, filter: `tls.handshake.type == ${ht}` });
          if (sp.sni) {
            add("tls.handshake.extensions_server_name", sp.sni);
            rec.children!.push({ text: "Extension: server_name (len=" + (sp.sni.length + 5) + ")", children: [{ text: `Server Name: ${sp.sni}`, filter: `tls.handshake.extensions_server_name == "${sp.sni}"` }] });
          }
          info = sp.tls === "client_hello" ? `Client Hello (SNI=${sp.sni})` : "Server Hello";
        } else {
          rec.children!.push({ text: "Encrypted Application Data: " + app.slice(5, 21).map(hex2).join("") + "…" });
          info = "Application Data";
        }
        appLayers.push({ key: "tls", title: "Transport Layer Security", nodes: [rec] });
      } else if (tc.payload) {
        payloadText = tc.payload;
        const isHttp = (tc.dport === 8080 || tc.sport === 8080) && /^(GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH) |^HTTP\/1\.[01] /.test(tc.payload);
        if (isHttp) {
          proto = "HTTP";
          const h = parseHttp(tc.payload);
          add("http", 1);
          const nodes: TreeNode[] = [];
          const reqM = /^(\S+) (\S+) (HTTP\/1\.[01])$/.exec(h.first);
          if (reqM) {
            add("http.request", 1);
            add("http.request.method", reqM[1]);
            add("http.request.uri", reqM[2]);
            add("http.request.version", reqM[3]);
            nodes.push({
              text: `${h.first}\\r\\n`,
              children: [
                { text: `Request Method: ${reqM[1]}`, filter: `http.request.method == "${reqM[1]}"` },
                { text: `Request URI: ${reqM[2]}`, filter: `http.request.uri == "${reqM[2]}"` },
                { text: `Request Version: ${reqM[3]}` },
              ],
            });
            const ct = h.headers.find(([k]) => k.toLowerCase() === "content-type")?.[1];
            info = `${h.first}${ct ? `  (${ct})` : ""}`;
          } else {
            const m = /^(HTTP\/1\.[01]) (\d{3}) (.*)$/.exec(h.first)!;
            add("http.response", 1);
            add("http.response.code", Number(m[2]));
            add("http.response.phrase", m[3]);
            nodes.push({ text: `${h.first}\\r\\n`, children: [{ text: `Response Version: ${m[1]}` }, { text: `Status Code: ${m[2]}`, filter: `http.response.code == ${m[2]}` }, { text: `Response Phrase: ${m[3]}` }] });
            info = h.first;
          }
          const FIELD: Record<string, string> = {
            host: "http.host",
            "user-agent": "http.user_agent",
            authorization: "http.authorization",
            cookie: "http.cookie",
            "set-cookie": "http.set_cookie",
            "content-type": "http.content_type",
            "content-length": "http.content_length",
            location: "http.location",
            accept: "http.accept",
          };
          for (const [k, v] of h.headers) {
            const f = FIELD[k.toLowerCase()];
            const val: FieldVal = f === "http.content_length" ? Number(v) : v;
            if (f) add(f, val);
            const node: TreeNode = { text: `${k}: ${v}\\r\\n`, filter: f ? (typeof val === "number" ? `${f} == ${val}` : `${f} contains "${v.replace(/"/g, '\\"').slice(0, 40)}"`) : undefined };
            if (k.toLowerCase() === "authorization" && v.startsWith("Basic ")) {
              const cred = atob(v.slice(6));
              node.children = [{ text: `Credentials: ${cred}` }];
            }
            if (k.toLowerCase() === "cookie" || k.toLowerCase() === "set-cookie") {
              const [pair] = v.split(";");
              node.children = [{ text: `Cookie pair: ${pair}` }];
            }
            nodes.push(node);
          }
          nodes.push({ text: "\\r\\n" });
          if (h.body) nodes.push({ text: `File Data: ${h.body.length} bytes`, children: [{ text: h.body.replace(/\r?\n/g, "\\n") }] });
          appLayers.push({ key: "http", title: "Hypertext Transfer Protocol", nodes });
        } else {
          add("data", 1);
          add("data.len", app.length);
          appLayers.push({ key: "data", title: `Data (${app.length} bytes)`, nodes: [{ text: `Data: ${app.slice(0, 24).map(hex2).join("")}${app.length > 24 ? "…" : ""}` }, { text: `[Length: ${app.length}]`, filter: `data.len == ${app.length}` }] });
        }
      }
    } else if (sp.udp) {
      ipProto = 17;
      const u = sp.udp;
      srcPort = u.sport;
      dstPort = u.dport;
      app = dnsBytes(u.dns);
      l4 = [...u16(u.sport), ...u16(u.dport), ...u16(8 + app.length), 0, 0];
      add("udp", 1);
      add("udp.srcport", u.sport);
      add("udp.dstport", u.dport);
      add("udp.port", u.sport, u.dport);
      add("udp.length", 8 + app.length);
      l4Layer = {
        key: "udp",
        title: `User Datagram Protocol, Src Port: ${u.sport}, Dst Port: ${u.dport}`,
        nodes: [
          { text: `Source Port: ${u.sport}`, filter: `udp.srcport == ${u.sport}` },
          { text: `Destination Port: ${u.dport}`, filter: `udp.dstport == ${u.dport}` },
          { text: `Length: ${8 + app.length}` },
          { text: "Checksum: 0x0000 [zero-value ignored]" },
        ],
      };
      proto = "DNS";
      const d = u.dns;
      add("dns", 1);
      add("dns.id", d.id);
      add("dns.flags.response", d.response ? 1 : 0);
      add("dns.qry.name", d.qname);
      add("dns.qry.type", 1);
      add("dns.count.answers", d.response && d.answer ? 1 : 0);
      if (d.response && d.answer) add("dns.a", d.answer);
      const nodes: TreeNode[] = [
        { text: `Transaction ID: ${hex4(d.id)}`, filter: `dns.id == ${hex4(d.id)}` },
        { text: `Flags: ${hex4(d.response ? 0x8180 : 0x0100)} Standard query${d.response ? " response, No error" : ""}`, children: [{ text: `${d.response ? 1 : 0}... .... .... .... = Response: Message is a ${d.response ? "response" : "query"}`, filter: `dns.flags.response == ${d.response ? 1 : 0}` }] },
        { text: "Questions: 1" },
        { text: `Answer RRs: ${d.response && d.answer ? 1 : 0}` },
        { text: "Queries", children: [{ text: `${d.qname}: type A, class IN`, children: [{ text: `Name: ${d.qname}`, filter: `dns.qry.name == "${d.qname}"` }, { text: `[Name Length: ${d.qname.length}]` }, { text: `[Label Count: ${d.qname.split(".").length}]` }, { text: "Type: A (1) (Host Address)" }, { text: "Class: IN (0x0001)" }] }] },
      ];
      if (d.response && d.answer) nodes.push({ text: "Answers", children: [{ text: `${d.qname}: type A, class IN, addr ${d.answer}`, children: [{ text: "Time to live: 60 (1 minute)" }, { text: `Address: ${d.answer}`, filter: `dns.a == ${d.answer}` }] }] });
      appLayers.push({ key: "dns", title: `Domain Name System (${d.response ? "response" : "query"})`, nodes });
      info = d.response ? `Standard query response ${hex4(d.id)} A ${d.qname}${d.answer ? ` A ${d.answer}` : ""}` : `Standard query ${hex4(d.id)} A ${d.qname}`;
    } else if (sp.icmp) {
      ipProto = 1;
      proto = "ICMP";
      const ic = sp.icmp;
      const body = [ic.type, 0, 0, 0, ...u16(ic.id), ...u16(ic.seq), ...enc(PING_DATA)];
      const ck = csum(body);
      body[2] = ck >>> 8;
      body[3] = ck & 255;
      l4 = body;
      add("icmp", 1);
      add("icmp.type", ic.type);
      add("icmp.code", 0);
      add("icmp.seq", ic.seq);
      add("data", 1);
      add("data.len", PING_DATA.length);
      const kind = ic.type === 8 ? "Echo (ping) request" : "Echo (ping) reply";
      l4Layer = {
        key: "icmp",
        title: "Internet Control Message Protocol",
        nodes: [
          { text: `Type: ${ic.type} (${kind})`, filter: `icmp.type == ${ic.type}` },
          { text: "Code: 0" },
          { text: `Checksum: ${hex4(ck)} [correct]` },
          { text: `Identifier (BE): ${ic.id} (${hex4(ic.id)})` },
          { text: `Sequence Number (BE): ${ic.seq} (${hex4(ic.seq)})`, filter: `icmp.seq == ${ic.seq}` },
          { text: `Data (${PING_DATA.length} bytes)`, children: [{ text: `Data: ${enc(PING_DATA).map(hex2).join("")}` }] },
        ],
      };
      info = `${kind}  id=${hex4(ic.id)}, seq=${ic.seq}, ttl=${TTL[sp.src] ?? 64}`;
    }

    // IPv4
    const total = 20 + l4.length + app.length;
    const ttl = TTL[sp.src] ?? 64;
    const id = ipId++;
    const iph = [0x45, 0, ...u16(total), ...u16(id), 0x40, 0, ttl, ipProto, 0, 0, ...ipb(sp.src), ...ipb(sp.dst)];
    const ipck = csum(iph);
    iph[10] = ipck >>> 8;
    iph[11] = ipck & 255;
    const eth = [...macb(macOf(sp.dst)), ...macb(macOf(sp.src)), 0x08, 0x00];
    const bytes = [...eth, ...iph, ...l4, ...app];
    const len = bytes.length;
    const protoName = ipProto === 6 ? "TCP (6)" : ipProto === 17 ? "UDP (17)" : "ICMP (1)";
    add("frame", 1);
    add("frame.number", no);
    add("frame.len", len);
    add("frame.time_relative", Number(sp.t.toFixed(6)));
    add("eth", 1);
    add("eth.src", macOf(sp.src));
    add("eth.dst", macOf(sp.dst));
    add("eth.addr", macOf(sp.src), macOf(sp.dst));
    add("ip", 1);
    add("ip.src", sp.src);
    add("ip.dst", sp.dst);
    add("ip.addr", sp.src, sp.dst);
    add("ip.ttl", ttl);
    add("ip.proto", ipProto);
    add("ip.len", total);
    add("ip.id", id);

    const stack = ["eth", "ethertype", "ip", ipProto === 6 ? "tcp" : ipProto === 17 ? "udp" : "icmp", ...appLayers.map((l) => l.key)].join(":");
    add("frame.protocols", stack);
    let off = 0;
    const withRange = (l: Omit<PcapLayer, "range">, n: number): PcapLayer => {
      const r: PcapLayer = { ...l, range: [off, off + n] };
      off += n;
      return r;
    };
    layers.push({
      key: "frame",
      title: `Frame ${no}: ${len} bytes on wire (${len * 8} bits), ${len} bytes captured (${len * 8} bits)`,
      range: [0, len],
      nodes: [
        { text: `Frame Number: ${no}`, filter: `frame.number == ${no}` },
        { text: `[Time since reference or first frame: ${sp.t.toFixed(6)} seconds]` },
        { text: `Frame Length: ${len} bytes (${len * 8} bits)`, filter: `frame.len == ${len}` },
        { text: `[Protocols in frame: ${stack}]` },
      ],
    });
    layers.push(
      withRange(
        {
          key: "eth",
          title: `Ethernet II, Src: ${macOf(sp.src)}, Dst: ${macOf(sp.dst)}`,
          nodes: [
            { text: `Destination: ${macOf(sp.dst)}`, filter: `eth.dst == ${macOf(sp.dst)}` },
            { text: `Source: ${macOf(sp.src)}`, filter: `eth.src == ${macOf(sp.src)}` },
            { text: "Type: IPv4 (0x0800)" },
          ],
        },
        14,
      ),
    );
    layers.push(
      withRange(
        {
          key: "ip",
          title: `Internet Protocol Version 4, Src: ${sp.src}, Dst: ${sp.dst}`,
          nodes: [
            { text: "0100 .... = Version: 4" },
            { text: ".... 0101 = Header Length: 20 bytes (5)" },
            { text: `Total Length: ${total}`, filter: `ip.len == ${total}` },
            { text: `Identification: ${hex4(id)} (${id})`, filter: `ip.id == ${hex4(id)}` },
            { text: "Flags: 0x2, Don't fragment" },
            { text: `Time to Live: ${ttl}`, filter: `ip.ttl == ${ttl}` },
            { text: `Protocol: ${protoName}`, filter: `ip.proto == ${ipProto}` },
            { text: `Header Checksum: ${hex4(ipck)} [correct]` },
            { text: `Source Address: ${sp.src}`, filter: `ip.src == ${sp.src}` },
            { text: `Destination Address: ${sp.dst}`, filter: `ip.dst == ${sp.dst}` },
          ],
        },
        20,
      ),
    );
    if (l4Layer) layers.push(withRange(l4Layer, l4.length));
    for (const l of appLayers) layers.push(withRange(l, app.length));

    return {
      no,
      time: Number(sp.t.toFixed(6)),
      srcIp: sp.src,
      srcPort,
      dstIp: sp.dst,
      dstPort,
      protocol: proto,
      length: len,
      info,
      streamId,
      layers,
      payloadText,
      rawHex: bytes.map(hex2).join(""),
      fields,
    };
  });
}

/* ---------------- ミッション ---------------- */

export type PcapMissionId = "m1" | "m2" | "m3" | "m4" | "m5";
export interface PcapMission {
  id: PcapMissionId;
  no: number;
  title: string;
  level: "入門" | "実戦" | "上級" | "総合";
  goal: string;
  answerLabel: string;
  placeholder: string;
  hints: Hint3;
  explain: { attack: string; cause: string; defense: string };
  chips: { label: string; filter: string }[];
}

export const PCAP_MISSIONS: PcapMission[] = [
  {
    id: "m1",
    no: 1,
    title: "ポートスキャン元 IP の特定",
    level: "入門",
    goal: "管理サーバー 10.20.4.20 に対し、短時間に多数のポートへ SYN だけを送りつけて「開いているポート」を探った偵察元がいます。その送信元 IP アドレスを特定して提出してください。",
    answerLabel: "スキャン元の IP アドレス",
    placeholder: "例: 192.0.2.1",
    hints: [
      "まず tcp でフィルタし、Info 列の [SYN] に注目しましょう。同じ送信元から、宛先ポートだけが 21・22・23… と次々変わっていく流れが、スキャンの特徴です。",
      "SYN だけ（ACK なし）のパケットは tcp.flags.syn == 1 && tcp.flags.ack == 0 で絞り込めます。社内の端末も、通常の接続開始で SYN を 1 回送ることがあります。",
      "tcp.flags.syn == 1 && tcp.flags.ack == 0 の結果で、宛先ポートが 8 種類に広がっている送信元が答えです。閉じたポートは RST,ACK で、開いたポートは SYN,ACK で応答しています。",
    ],
    explain: {
      attack: "外部の 203.0.113.99 が、管理サーバーの 8 ポートへ SYN を連続送信（ハーフオープンスキャン）。22 と 8080 が SYN,ACK を返し、「開いている」と知られた。",
      cause: "管理サーバーの 22（SSH）と 8080（管理画面）が、インターネットから到達可能な状態で公開されていた。",
      defense: "管理系ポートはインターネットに公開せず、VPN・接続元 IP 制限の内側に置く。IDS / FW で SYN スキャンを検知し、送信元を自動遮断する。",
    },
    chips: [
      { label: "tcp", filter: "tcp" },
      { label: "SYN だけ", filter: "tcp.flags.syn == 1 && tcp.flags.ack == 0" },
      { label: "RST を除外", filter: "tcp && !tcp.flags.reset" },
    ],
  },
  {
    id: "m2",
    no: 2,
    title: "平文 HTTP で漏洩した認証情報",
    level: "入門",
    goal: "社員の端末 10.20.4.15 が、暗号化されていない HTTP（ポート 8080）で管理画面にログインしています。通信路に平文で流れた認証情報（パスワード、または user:password、またはセッション Cookie の値）を特定して提出してください。",
    answerLabel: "漏洩した認証情報（パスワード等）",
    placeholder: "例: user:password",
    hints: [
      "http でフィルタすると、平文の HTTP だけが残ります。ログイン処理は、多くの場合 POST です。",
      "http.request.method == \"POST\" で絞り、パケット詳細の Hypertext Transfer Protocol を開きます。Authorization ヘッダはありますか？",
      "Authorization: Basic の後ろは Base64 で、暗号ではありません。詳細ツリーの Credentials 行、またはデコーダ（Base64）で user:password が読めます。",
    ],
    explain: {
      attack: "ログイン要求の Authorization: Basic（Base64）と、応答の Set-Cookie: ADMINSESSID が平文で流れ、盗聴した攻撃者が同じ Cookie で外部から /admin/export にアクセスした。",
      cause: "管理画面が HTTPS ではなく、平文 HTTP で提供されていた。Basic 認証は Base64 で「符号化」しているだけで、暗号化ではない。",
      defense: "管理画面は TLS（HTTPS）必須にし、HSTS と Cookie の Secure / HttpOnly / SameSite を付ける。漏れたパスワードとセッションは、ただちに失効させる。",
    },
    chips: [
      { label: "http", filter: "http" },
      { label: "POST だけ", filter: 'http.request.method == "POST"' },
      { label: "Cookie を含む", filter: "http.cookie || http.set_cookie" },
    ],
  },
  {
    id: "m3",
    no: 3,
    title: "Follow TCP Stream で分割ペイロードを復元",
    level: "実戦",
    goal: "感染端末 10.20.4.15 が、外部の不審な IP へ TCP 接続を張り、遠隔操作（リバースシェル）を受けています。そのストリームを Follow TCP Stream で再構成し、盗み出された機密ファイル名、またはファイル内のコードネームを特定して提出してください（1 つのパケットだけでは、文字列が途中で分割されています）。",
    answerLabel: "機密ファイル名 または コードネーム",
    placeholder: "例: secret.csv または CODE-1",
    hints: [
      "社外の IP と通信している TCP を探しましょう。ip.addr == 10.20.4.15 && !(tcp.port == 443) && tcp などが手がかりです。見慣れないポート番号はありませんか？",
      "怪しい接続のパケットを 1 つ選び、詳細ペインの「Follow TCP Stream」を押します。赤（端末 → 外部）と青（外部 → 端末）で、会話が復元されます。",
      "青（攻撃者の命令）の cat コマンドの対象ファイル名と、赤（端末の出力）の codename: の行を読みます。どちらも、2 つのパケットにまたがって分割されています。",
    ],
    explain: {
      attack: "感染端末が 198.51.100.66:4444 へ外向きに接続（リバースシェル）。攻撃者は id で権限を確認し、cat で給与データ（ORION-7 計画）を読み出した。",
      cause: "端末からインターネットへの任意ポートの外向き通信が許可され、EDR も 4444/tcp の不審な対話型通信を検知しなかった。",
      defense: "外向き通信をプロキシ経由・許可リスト制にし、非標準ポートへの直接接続を遮断する。機密ファイルは DLP と暗号化で保護し、端末上の不審プロセスを EDR で止める。",
    },
    chips: [
      { label: "443 以外の TCP", filter: "ip.addr == 10.20.4.15 && tcp && !(tcp.port == 443)" },
      { label: "データあり", filter: "tcp.len > 0" },
      { label: "ポート 4444", filter: "tcp.port == 4444" },
    ],
  },
  {
    id: "m4",
    no: 4,
    title: "DNS トンネリングの持ち出しデータ解読",
    level: "上級",
    goal: "感染端末は、DNS の問い合わせ名（サブドメイン）にデータを埋め込んで、社外へ少しずつ持ち出しています。不審なクエリを集めて並べ、埋め込まれた Hex をデコードして、持ち出された秘密コードを特定して提出してください。",
    answerLabel: "持ち出された秘密コード",
    placeholder: "例: KEY-0000",
    hints: [
      "dns でフィルタし、普段は見ない長いサブドメインのクエリを探します。同じドメインへの問い合わせが、連番付きで繰り返されていませんか？",
      "dns.qry.name contains \"cdn-telemetry\" && dns.flags.response == 0 で、問い合わせだけを連番順に並べます。2 番目のラベル（0001 の次）が、データ本体です。",
      "4 つのクエリの 2 番目のラベルを、連番順にそのままつなげ、デコーダの「Hex → 文字列」に貼ります。VAULT= の後ろが秘密コードです。",
    ],
    explain: {
      attack: "感染端末が 0001.<hex>.exf.cdn-telemetry.example 形式のクエリを 4 回送信。攻撃者の権威 DNS が受け取り、連結して VAULT=ZEBRA-7731-QX を復元した。",
      cause: "社内 DNS が、任意の外部ドメインへの再帰問い合わせを無制限に転送していた。DNS は「止めにくい通信」なので、持ち出し経路に悪用されやすい。",
      defense: "DNS の問い合わせログを監視し、長いラベル・高エントロピー・同一ドメインへの大量クエリを検知する。外部への再帰は社内リゾルバ経由に限定し、新規ドメインを遮断する。",
    },
    chips: [
      { label: "dns", filter: "dns" },
      { label: "問い合わせだけ", filter: "dns && dns.flags.response == 0" },
      { label: "名前で絞る", filter: 'dns.qry.name contains "corp"' },
    ],
  },
  {
    id: "m5",
    no: 5,
    title: "インシデント総括と最優先の遮断ルール",
    level: "総合",
    goal: "ここまでの調査（C2 ストリームの Follow と、dns フィルタでの持ち出し確認）を踏まえ、ファイアウォールで最初に遮断すべき通信先（IP:ポート）と、最優先で行う対策の正しい組み合わせを選んで提出してください。",
    answerLabel: "遮断する通信先と最優先の対策",
    placeholder: "",
    hints: [
      "スキャン元は偵察にすぎず、今まさに端末を遠隔操作している通信はどれでしょうか。Statistics の代わりに、ip.addr == 10.20.4.15 で端末の通信を一覧してみましょう。",
      "Follow TCP Stream で、外部から命令が届いていた接続の、相手 IP とポートを確認します。その接続は、端末から外へ張られています。",
      "遮断先は 198.51.100.66:4444。ただし遮断だけでは、端末に残ったマルウェアが DNS トンネル等の別経路で通信を続けます。端末をネットワークから隔離するのが最優先です。",
    ],
    explain: {
      attack: "時系列: 2.0s SYN スキャン → 3.1s 平文 HTTP で管理者ログイン（認証情報漏洩）→ 5.0s 感染端末が C2:4444 へ接続 → 7.0s 機密ファイル読み出し → 8.0s DNS トンネルで秘密コード持ち出し → 9.4s 盗んだ Cookie で管理画面から users を抜き出し。",
      cause: "端末の感染（C2 への常時接続）が全体の起点で、平文 HTTP と無制限の外向き通信・DNS 再帰が、被害を広げた。",
      defense: "最優先: ① 198.51.100.66:4444 を遮断し、10.20.4.15 を隔離（証拠保全のため電源は切らない）② 管理者パスワードとセッションの失効 ③ スキャン元の遮断・管理画面の非公開化と HTTPS 化 ④ DNS 監視の強化。",
    },
    chips: [
      { label: "端末の全通信", filter: "ip.addr == 10.20.4.15" },
      { label: "社外宛て", filter: "ip.addr == 10.20.4.15 && !(ip.dst == 10.20.0.0/16 && ip.src == 10.20.0.0/16)" },
      { label: "dns", filter: "dns" },
    ],
  },
];

export const PCAP_M5_TARGETS = ["198.51.100.66:4444", "203.0.113.99:8080", "142.250.196.100:443", "10.20.0.53:53", "10.20.4.20:8080"] as const;
export const PCAP_M5_ACTIONS: { id: string; label: string }[] = [
  { id: "isolate", label: "その通信先を遮断し、感染端末 10.20.4.15 をネットワークから隔離する" },
  { id: "scanner", label: "スキャン元だけを遮断して、様子を見る" },
  { id: "password", label: "管理者パスワードだけを変更する" },
  { id: "dns-stop", label: "社内 DNS サーバーを停止する" },
];

export const PCAP_COMMON_CHIPS: { label: string; filter: string }[] = [
  { label: "http", filter: "http" },
  { label: "dns", filter: "dns" },
  { label: "tcp", filter: "tcp" },
  { label: "tls", filter: "tls" },
  { label: "icmp", filter: "icmp" },
  { label: "ip.src == …", filter: "ip.src == 10.20.4.15" },
  { label: "tcp.port == …", filter: "tcp.port == 8080" },
  { label: "frame contains", filter: 'frame contains "admin"' },
];

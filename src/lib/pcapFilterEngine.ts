import { PCAP_ANSWERS, type FieldVal, type Packet, type PcapMissionId } from "@/data/pcapLabData";

/**
 * Wireshark 風ディスプレイフィルタ（/pcap-lab 専用）。eval / new Function は使わない。
 * 字句解析 → 再帰下降構文解析で AST を作り、AST を評価する。
 * 対応: プロトコル名・フィールドの存在、== != > < >= <=（eq ne gt lt ge le）、contains、
 *       && || !（and or not）、括弧、"文字列"、数値（10 進 / 0x16 進）、IPv4・CIDR（10.20.0.0/16）。
 */

type FType = "proto" | "num" | "str" | "ip" | "frame";
const F: Record<string, FType> = {
  frame: "frame",
  eth: "proto",
  ip: "proto",
  tcp: "proto",
  udp: "proto",
  icmp: "proto",
  http: "proto",
  dns: "proto",
  tls: "proto",
  data: "proto",
  "frame.number": "num",
  "frame.len": "num",
  "frame.time_relative": "num",
  "frame.protocols": "str",
  "eth.src": "str",
  "eth.dst": "str",
  "eth.addr": "str",
  "ip.src": "ip",
  "ip.dst": "ip",
  "ip.addr": "ip",
  "ip.ttl": "num",
  "ip.proto": "num",
  "ip.len": "num",
  "ip.id": "num",
  "tcp.srcport": "num",
  "tcp.dstport": "num",
  "tcp.port": "num",
  "tcp.stream": "num",
  "tcp.seq": "num",
  "tcp.ack": "num",
  "tcp.len": "num",
  "tcp.flags": "num",
  "tcp.flags.syn": "num",
  "tcp.flags.ack": "num",
  "tcp.flags.fin": "num",
  "tcp.flags.reset": "num",
  "tcp.flags.psh": "num",
  "tcp.window_size": "num",
  "udp.srcport": "num",
  "udp.dstport": "num",
  "udp.port": "num",
  "udp.length": "num",
  "icmp.type": "num",
  "icmp.code": "num",
  "icmp.seq": "num",
  "data.len": "num",
  "http.request": "proto",
  "http.response": "proto",
  "http.request.method": "str",
  "http.request.uri": "str",
  "http.request.version": "str",
  "http.response.code": "num",
  "http.response.phrase": "str",
  "http.host": "str",
  "http.user_agent": "str",
  "http.authorization": "str",
  "http.cookie": "str",
  "http.set_cookie": "str",
  "http.content_type": "str",
  "http.content_length": "num",
  "http.location": "str",
  "http.accept": "str",
  "dns.id": "num",
  "dns.flags.response": "num",
  "dns.qry.name": "str",
  "dns.qry.type": "num",
  "dns.count.answers": "num",
  "dns.a": "ip",
  "tls.record.content_type": "num",
  "tls.handshake.type": "num",
  "tls.handshake.extensions_server_name": "str",
};
export const FILTER_FIELDS = Object.keys(F);
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------------- 字句解析 ---------------- */
type Tok = { t: "op" | "lp" | "rp" | "and" | "or" | "not" | "str" | "word"; v: string; pos: number };
const WORD_OPS: Record<string, string> = { eq: "==", ne: "!=", gt: ">", lt: "<", ge: ">=", le: "<=", contains: "contains" };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "(") {
      out.push({ t: "lp", v: c, pos: i++ });
      continue;
    }
    if (c === ")") {
      out.push({ t: "rp", v: c, pos: i++ });
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === "&&") {
      out.push({ t: "and", v: two, pos: i });
      i += 2;
      continue;
    }
    if (two === "||") {
      out.push({ t: "or", v: two, pos: i });
      i += 2;
      continue;
    }
    if (two === "==" || two === "!=" || two === ">=" || two === "<=") {
      out.push({ t: "op", v: two, pos: i });
      i += 2;
      continue;
    }
    if (c === "!") {
      out.push({ t: "not", v: c, pos: i++ });
      continue;
    }
    if (c === ">" || c === "<") {
      out.push({ t: "op", v: c, pos: i++ });
      continue;
    }
    if (c === "=") throw new Error(`"=" は使えません。比較には "==" を使ってください（${i + 1} 文字目）`);
    if (c === "&" || c === "|") throw new Error(`"${c}" は 2 つ重ねて "${c}${c}" と書きます（${i + 1} 文字目）`);
    if (c === '"') {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== '"') {
        if (src[j] === "\\" && j + 1 < src.length) {
          s += src[j + 1];
          j += 2;
        } else s += src[j++];
      }
      if (j >= src.length) throw new Error("文字列の閉じる \" がありません");
      out.push({ t: "str", v: s, pos: i });
      i = j + 1;
      continue;
    }
    const m = /^[A-Za-z0-9_.:\-/]+/.exec(src.slice(i));
    if (!m) throw new Error(`"${c}" は使えない文字です（${i + 1} 文字目）`);
    const w = m[0];
    const lw = w.toLowerCase();
    if (lw === "and") out.push({ t: "and", v: w, pos: i });
    else if (lw === "or") out.push({ t: "or", v: w, pos: i });
    else if (lw === "not") out.push({ t: "not", v: w, pos: i });
    else if (has(WORD_OPS, lw)) out.push({ t: "op", v: WORD_OPS[lw], pos: i });
    else if (lw === "matches" || lw === "in") throw new Error(`"${w}" はこのラボでは未対応です（== や contains を使ってください）`);
    else out.push({ t: "word", v: w, pos: i });
    i += w.length;
  }
  return out;
}

/* ---------------- 構文解析 ---------------- */
type Lit = { kind: "num"; n: number } | { kind: "str"; s: string } | { kind: "ip"; net: number; mask: number };
export type Ast = { k: "and" | "or"; a: Ast; b: Ast } | { k: "not"; a: Ast } | { k: "has"; f: string } | { k: "cmp"; f: string; op: string; lit: Lit };

const ipToInt = (s: string): number | null => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  if (p.some((x) => x > 255)) return null;
  return ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;
};
function parseIpLit(s: string): Lit | null {
  const [a, b] = s.split("/");
  const n = ipToInt(a);
  if (n === null) return null;
  const bits = b === undefined ? 32 : Number(b);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32 || (b !== undefined && !/^\d+$/.test(b))) return null;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return { kind: "ip", net: (n & mask) >>> 0, mask };
}
function parseNum(s: string): number | null {
  if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const l = s.toLowerCase();
  if (l === "true") return 1;
  if (l === "false") return 0;
  return null;
}

function parse(toks: Tok[]): { ast: Ast; fields: string[] } {
  let p = 0;
  const fields: string[] = [];
  const peek = () => toks[p];
  const near = (t?: Tok) => (t ? `"${t.v}"（${t.pos + 1} 文字目）` : "式の終わり");
  const orE = (): Ast => {
    let a = andE();
    while (peek()?.t === "or") {
      p++;
      a = { k: "or", a, b: andE() };
    }
    return a;
  };
  const andE = (): Ast => {
    let a = notE();
    while (peek()?.t === "and") {
      p++;
      a = { k: "and", a, b: notE() };
    }
    return a;
  };
  const notE = (): Ast => {
    if (peek()?.t === "not") {
      p++;
      return { k: "not", a: notE() };
    }
    return prim();
  };
  const prim = (): Ast => {
    const t = peek();
    if (!t) throw new Error("式が途中で終わっています");
    if (t.t === "lp") {
      p++;
      const e = orE();
      if (peek()?.t !== "rp") throw new Error(`")" がありません：${near(peek())}`);
      p++;
      return e;
    }
    if (t.t !== "word") throw new Error(`ここにはフィールド名かプロトコル名が必要です：${near(t)}`);
    const f = t.v.toLowerCase();
    if (!has(F, f)) throw new Error(`"${t.v}" はフィールド名でもプロトコル名でもありません`);
    p++;
    fields.push(f);
    const op = peek();
    if (op?.t !== "op") return { k: "has", f };
    p++;
    const lt = peek();
    if (!lt || (lt.t !== "word" && lt.t !== "str")) throw new Error(`"${op.v}" の右側に値が必要です：${near(lt)}`);
    p++;
    const ty = F[f];
    if (ty === "proto") throw new Error(`"${f}" はプロトコル名なので、比較できません（例: ${f} だけで使います）`);
    if (op.v === "contains") {
      if (ty !== "str" && ty !== "frame") throw new Error(`"${f}" には contains を使えません（文字列のフィールドだけです）`);
      return { k: "cmp", f, op: "contains", lit: { kind: "str", s: lt.v } };
    }
    if (ty === "frame") throw new Error(`frame は contains で使います（例: frame contains "admin"）`);
    if (ty === "num") {
      const n = lt.t === "word" ? parseNum(lt.v) : null;
      if (n === null) throw new Error(`"${lt.v}" は ${f} に使える数値ではありません`);
      return { k: "cmp", f, op: op.v, lit: { kind: "num", n } };
    }
    if (ty === "ip") {
      const lit = lt.t === "word" ? parseIpLit(lt.v) : parseIpLit(lt.v);
      if (!lit) throw new Error(`"${lt.v}" は有効な IPv4 アドレス（または CIDR）ではありません`);
      if (op.v !== "==" && op.v !== "!=") throw new Error(`IP アドレスには == か != を使ってください`);
      return { k: "cmp", f, op: op.v, lit };
    }
    if (op.v !== "==" && op.v !== "!=") throw new Error(`文字列には == か != か contains を使ってください`);
    return { k: "cmp", f, op: op.v, lit: { kind: "str", s: lt.v } };
  };
  const ast = orE();
  if (p < toks.length) throw new Error(`余分な記述があります：${near(toks[p])}（&& や || でつなぎましょう）`);
  return { ast, fields };
}

/* ---------------- 評価 ---------------- */
const frameAsciiCache = new WeakMap<Packet, string>();
function frameAscii(pk: Packet): string {
  let s = frameAsciiCache.get(pk);
  if (s === undefined) {
    s = "";
    for (let i = 0; i < pk.rawHex.length; i += 2) s += String.fromCharCode(parseInt(pk.rawHex.slice(i, i + 2), 16));
    frameAsciiCache.set(pk, s);
  }
  return s;
}
const vals = (pk: Packet, f: string): FieldVal[] => (has(pk.fields, f) ? pk.fields[f] : []);

function cmpOne(v: FieldVal, op: string, lit: Lit): boolean {
  if (lit.kind === "ip") {
    const n = typeof v === "string" ? ipToInt(v) : null;
    return n !== null && ((n & lit.mask) >>> 0) === lit.net;
  }
  if (lit.kind === "num") {
    if (typeof v !== "number") return false;
    switch (op) {
      case "==":
        return v === lit.n;
      case ">":
        return v > lit.n;
      case "<":
        return v < lit.n;
      case ">=":
        return v >= lit.n;
      case "<=":
        return v <= lit.n;
      default:
        return false;
    }
  }
  const s = String(v);
  return op === "contains" ? s.includes(lit.s) : s === lit.s;
}

export function evalAst(a: Ast, pk: Packet): boolean {
  switch (a.k) {
    case "and":
      return evalAst(a.a, pk) && evalAst(a.b, pk);
    case "or":
      return evalAst(a.a, pk) || evalAst(a.b, pk);
    case "not":
      return !evalAst(a.a, pk);
    case "has":
      return vals(pk, a.f).length > 0;
    case "cmp": {
      if (a.f === "frame") return a.lit.kind === "str" && frameAscii(pk).includes(a.lit.s);
      const vs = vals(pk, a.f);
      // Wireshark と同じく、"!=" は「どの値も等しくない」（ip.addr != X は、送信元・宛先のどちらも X でない）
      if (a.op === "!=") return vs.length > 0 && !vs.some((v) => cmpOne(v, "==", a.lit));
      return vs.some((v) => cmpOne(v, a.op, a.lit));
    }
  }
}

export type Compiled = { ok: true; empty: boolean; test: (p: Packet) => boolean; fields: string[] } | { ok: false; error: string };

export function compileFilter(text: string): Compiled {
  const src = text.trim();
  if (src === "") return { ok: true, empty: true, test: () => true, fields: [] };
  if (src.length > 500) return { ok: false, error: "フィルタが長すぎます（500 文字まで）" };
  try {
    const { ast, fields } = parse(lex(src));
    return { ok: true, empty: false, test: (p) => evalAst(ast, p), fields };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "フィルタを解釈できません" };
  }
}

export function applyFilter(packets: Packet[], text: string): { ok: true; rows: Packet[]; fields: string[] } | { ok: false; error: string } {
  const c = compileFilter(text);
  if (!c.ok) return c;
  return { ok: true, rows: packets.filter(c.test), fields: c.fields };
}

/* ---------------- Follow TCP Stream ---------------- */
export interface StreamSeg {
  dir: "client" | "server";
  text: string;
  frames: number[];
}
export interface FollowResult {
  streamId: number;
  client: string;
  server: string;
  segs: StreamSeg[];
  clientBytes: number;
  serverBytes: number;
}
const printable = (bytes: number[]) => bytes.map((b) => (b === 10 || b === 13 || b === 9 || (b >= 32 && b < 127) ? String.fromCharCode(b) : ".")).join("").replace(/\r\n/g, "\n");

export function payloadBytes(pk: Packet): number[] {
  const n = (has(pk.fields, "tcp.len") ? Number(pk.fields["tcp.len"][0]) : 0) || 0;
  if (n === 0) return [];
  const out: number[] = [];
  for (let i = pk.rawHex.length - n * 2; i < pk.rawHex.length; i += 2) out.push(parseInt(pk.rawHex.slice(i, i + 2), 16));
  return out;
}

/** 同じ tcp.stream のペイロードを時系列で連結し、同じ向きが続く部分は 1 つにまとめる（Wireshark と同じ表示） */
export function followTcpStream(packets: Packet[], streamId: number): FollowResult | null {
  const ps = packets.filter((p) => p.streamId === streamId).sort((a, b) => a.time - b.time);
  if (ps.length === 0) return null;
  const syn = ps.find((p) => has(p.fields, "tcp.flags.syn") && p.fields["tcp.flags.syn"][0] === 1 && p.fields["tcp.flags.ack"][0] === 0) ?? ps[0];
  const client = `${syn.srcIp}:${syn.srcPort}`;
  const server = `${syn.dstIp}:${syn.dstPort}`;
  const segs: StreamSeg[] = [];
  let clientBytes = 0;
  let serverBytes = 0;
  for (const p of ps) {
    const b = payloadBytes(p);
    if (b.length === 0) continue;
    const dir: StreamSeg["dir"] = `${p.srcIp}:${p.srcPort}` === client ? "client" : "server";
    if (dir === "client") clientBytes += b.length;
    else serverBytes += b.length;
    const text = printable(b);
    const last = segs[segs.length - 1];
    if (last && last.dir === dir) {
      last.text += text;
      last.frames.push(p.no);
    } else segs.push({ dir, text, frames: [p.no] });
  }
  return { streamId, client, server, segs, clientBytes, serverBytes };
}

/* ---------------- Hex ダンプ ---------------- */
export interface HexRow {
  offset: string;
  start: number;
  bytes: number[];
}
export function hexRows(rawHex: string): HexRow[] {
  const bytes: number[] = [];
  for (let i = 0; i < rawHex.length; i += 2) bytes.push(parseInt(rawHex.slice(i, i + 2), 16));
  const rows: HexRow[] = [];
  for (let i = 0; i < bytes.length; i += 16) rows.push({ offset: i.toString(16).padStart(4, "0"), start: i, bytes: bytes.slice(i, i + 16) });
  return rows;
}
export const asciiOf = (b: number) => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".");

/* ---------------- デコーダ（調査用の補助） ---------------- */
export function decodeHex(input: string): { ok: true; text: string } | { ok: false; error: string } {
  const s = input.replace(/0x/gi, "").replace(/[\s:.,-]/g, "");
  if (s === "") return { ok: false, error: "Hex 文字列を入力してください" };
  if (!/^[0-9a-f]*$/i.test(s)) return { ok: false, error: "0-9 / a-f 以外の文字が含まれています（ラベルの連番やドメイン名は除いてください）" };
  if (s.length % 2) return { ok: false, error: "桁数が奇数です（2 桁で 1 バイト）" };
  let out = "";
  for (let i = 0; i < s.length; i += 2) out += asciiOf(parseInt(s.slice(i, i + 2), 16));
  return { ok: true, text: out };
}
export function decodeBase64(input: string): { ok: true; text: string } | { ok: false; error: string } {
  const s = input.trim().replace(/^Basic\s+/i, "").replace(/\s/g, "");
  if (s === "" || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) return { ok: false, error: "Base64 として正しくありません" };
  try {
    return { ok: true, text: Array.from(atob(s), (c) => asciiOf(c.charCodeAt(0))).join("") };
  } catch {
    return { ok: false, error: "Base64 として正しくありません" };
  }
}

/* ---------------- ミッション判定（調査で見つけた証跡の照合。認証ではなく、学習用の実績） ---------------- */
export interface Verdict {
  ok: boolean;
  message: string;
}
const A = PCAP_ANSWERS;
const OK: Verdict = { ok: true, message: "" };

export function judgePcap(id: Exclude<PcapMissionId, "m5">, input: string): Verdict {
  const t = input.trim();
  if (t === "") return { ok: false, message: "回答を入力してください。" };
  const basic = btoa(`${A.adminUser}:${A.adminPass}`);
  switch (id) {
    case "m1":
      return t === A.scannerIp ? OK : { ok: false, message: "その IP はスキャン元ではないようです。SYN だけを、多数のポートへ送っている送信元を探しましょう。" };
    case "m2":
      return [A.adminPass, `${A.adminUser}:${A.adminPass}`, basic, `Basic ${basic}`, A.session, `ADMINSESSID=${A.session}`].includes(t)
        ? OK
        : { ok: false, message: "平文で流れた認証情報と一致しません。POST の Authorization ヘッダ（Base64）か、Set-Cookie の値を確認しましょう。" };
    case "m3": {
      const l = t.toLowerCase();
      return l === A.codename.toLowerCase() || l === A.stolenFile || l.endsWith("/" + A.stolenFile)
        ? OK
        : { ok: false, message: "一致しません。1 パケットだけでは文字列が途中で切れています。Follow TCP Stream で再構成してから読みましょう。" };
    }
    case "m4": {
      const u = t.toUpperCase();
      return u === A.secretCode || u === A.secret ? OK : { ok: false, message: "秘密コードと一致しません。4 つのクエリの Hex 部分を「連番順に」つなげてから、デコードしましょう。" };
    }
  }
}

export function c2StreamId(packets: Packet[]): number | null {
  return packets.find((p) => p.dstPort === A.c2Port || p.srcPort === A.c2Port)?.streamId ?? null;
}

/** Mission 5：C2 ストリームの Follow と、dns フィルタの適用（実際の調査）を前提に、選択を判定する */
export function judgePcapM5(ctx: { followed: ReadonlySet<number>; usedDns: boolean }, packets: Packet[], target: string, action: string): Verdict {
  const sid = c2StreamId(packets);
  const didFollow = sid !== null && ctx.followed.has(sid);
  if (!didFollow || !ctx.usedDns) {
    const need = [!didFollow ? "不審な外部接続を Follow TCP Stream で追跡する" : "", !ctx.usedDns ? "dns を含むフィルタで DNS 通信を確認する" : ""].filter(Boolean).join("、");
    return { ok: false, message: `まず、解析画面で調査してください：${need}。` };
  }
  if (target !== A.c2) return { ok: false, message: "遮断先が違います。いま端末を遠隔操作している（命令が届いている）接続の、相手側 IP:ポートはどれでしょうか。" };
  if (action !== A.firstAction) return { ok: false, message: "遮断先は正解です。ただし、それだけでは感染端末が別の経路（DNS トンネル等）で通信を続けます。最優先の対策を選び直しましょう。" };
  return OK;
}

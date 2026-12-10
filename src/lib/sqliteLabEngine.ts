/**
 * SQLite Wasm 実戦ラボのエンジン。本物の SQLite（sql.js = WebAssembly）のインメモリ DB を使う。
 *
 * 設計:
 *  - この DB は、ブラウザのタブの中にしか存在しない（ネットワークにも、ディスクにも出ない）。壊しても resetDb() で新品に戻る。
 *  - 🔴 脆弱モード: 入力を文字列連結して、生の SQL を SQLite へ渡す。
 *    🟢 防御モード: `?` プレースホルダーに入力をバインドして渡す（入力は SQL として解釈されない）。
 *  - 画面には、SQLite へ実際に渡した SQL 文（またはバインド値）・実際に返ったレコード・SQLite の実エラーメッセージをそのまま返す。
 *  - クリア判定は、エンジンの実行結果（返ったレコード）から行う。入力文字列のパターン照合ではない。
 *  - このファイルは node からも読み込める（sql.js 本体は loadSqlJs() の中でだけ動的に読み込む）。
 */
import type { Database, SqlJsStatic } from "sql.js";

export type Mode = "vulnerable" | "safe";
export type Endpoint = "login" | "search" | "exists";
export type Cell = string | number | null;

export interface Part {
  text: string;
  /** true = ユーザー入力（脆弱モードでは連結された入力、防御モードでは ? プレースホルダー） */
  user: boolean;
}

export interface Outcome {
  endpoint: Endpoint;
  mode: Mode;
  /** 画面表示用：SQL を、固定部分とユーザー入力部分に分けたもの */
  parts: Part[];
  /** SQLite へ実際に渡した SQL 文 */
  sql: string;
  /** 防御モードのときに、? へバインドした値（脆弱モードは空） */
  binds: string[];
  columns: string[];
  rows: Cell[][];
  /** SQLite（またはラボの保護）のエラーメッセージ。なければ null */
  error: string | null;
  truncated: boolean;
  ms: number;
}

export const MAX_INPUT = 400;
export const MAX_ROWS = 50;
/** ブラウザのタブを固まらせる系（無限再帰・巨大メモリ・ファイル操作）だけは、ラボの保護として実行しない */
const GUARD = /recursive|randomblob|zeroblob|load_extension|attach\s|generate_series/i;

export async function loadSqlJs(): Promise<SqlJsStatic> {
  const mod = await import("sql.js");
  const init = (mod as unknown as { default: (cfg: { locateFile: (f: string) => string }) => Promise<SqlJsStatic> }).default;
  // 同一オリジンの /wasm/sql-wasm.wasm だけを読む（外部 CDN は使わない）
  return init({ locateFile: () => "/wasm/sql-wasm.wasm" });
}

const SCHEMA = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT,
  recovery_pin TEXT
);
CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  stock INTEGER NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL
);
CREATE TABLE internal_audit_secrets (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  note TEXT
);
`;

const PRODUCTS: [string, string, number, number, number][] = [
  ["ワイヤレスマウス", "周辺機器", 2980, 120, 1],
  ["メカニカルキーボード", "周辺機器", 12800, 45, 1],
  ["27インチ 4K モニター", "ディスプレイ", 42800, 18, 1],
  ["USB-C ハブ 7in1", "周辺機器", 5480, 200, 1],
  ["ノイズキャンセリングヘッドホン", "オーディオ", 28600, 32, 1],
  ["ウェブカメラ 1080p", "周辺機器", 4980, 64, 1],
  ["ポータブル SSD 1TB", "ストレージ", 11800, 77, 1],
  ["ゲーミングチェア", "家具", 33800, 9, 1],
  ["【社外秘】試作品 X-Proto 第2世代", "試作", 99999, 3, 0],
  ["【社外秘】来期の新モデル検討品", "試作", 88888, 1, 0],
];

const USERS: [string, string, string, string][] = [
  ["alice", "alice-Passw0rd", "user", "alice@shop.test"],
  ["bob", "bob-Passw0rd", "user", "bob@shop.test"],
  ["carol", "carol-Passw0rd", "user", "carol@shop.test"],
  ["dave", "dave-Passw0rd", "user", "dave@shop.test"],
];

const ADMIN_PASSWORD = "Adm1n!Corp#2024-x";
const ADMIN_TOKEN = "ADM-TKN-7f3c91e2a5b84d06";
const FLAG = "FLAG{sqlite_union_secret_dump_3f9a}";

function randomPin(): string {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1_000_000).padStart(6, "0");
}

export interface SecretValues {
  token: string;
  flag: string;
}

export interface Lab {
  /** DB を新品に戻す（PIN は毎回ランダムに作り直す） */
  resetDb(): void;
  version(): string;
  run(endpoint: Endpoint, mode: Mode, inputs: string[]): Outcome;
  /** 脆弱モードで実行したら、何件返ったか（防御モードの「対照実験」用。結果は画面に出さない） */
  dryVulnerableCount(endpoint: Endpoint, inputs: string[]): number | null;
  /** クリア判定用：DB の実際の値 */
  truth(): { adminPassword: string; adminPin: string; secrets: SecretValues };
  close(): void;
}

function toCell(v: unknown): Cell {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" || typeof v === "string") return v;
  if (v instanceof Uint8Array) return `[BLOB ${v.length} bytes]`;
  return String(v);
}

function exec(db: Database, sql: string, binds: string[]): { columns: string[]; rows: Cell[][]; error: string | null; truncated: boolean } {
  let stmt: ReturnType<Database["prepare"]> | null = null;
  try {
    stmt = db.prepare(sql);
    if (binds.length) stmt.bind(binds);
    const columns = stmt.getColumnNames();
    const rows: Cell[][] = [];
    let truncated = false;
    while (stmt.step()) {
      if (rows.length >= MAX_ROWS) {
        truncated = true;
        break;
      }
      rows.push((stmt.get() as unknown[]).map(toCell));
    }
    return { columns, rows, error: null, truncated };
  } catch (e) {
    return { columns: [], rows: [], error: e instanceof Error ? e.message : String(e), truncated: false };
  } finally {
    try {
      stmt?.free();
    } catch {
      /* 解放に失敗しても、続行する */
    }
  }
}

type Piece = string | { u: string };

interface Built {
  vulnerable: Piece[];
  safeSql: string;
  safeBinds: string[];
}

function build(endpoint: Endpoint, inputs: string[]): Built {
  const [a = "", b = ""] = inputs;
  switch (endpoint) {
    case "login":
      return {
        vulnerable: ["SELECT id, username, role FROM users WHERE username = '", { u: a }, "' AND password = '", { u: b }, "'"],
        safeSql: "SELECT id, username, role FROM users WHERE username = ? AND password = ?",
        safeBinds: [a, b],
      };
    case "search":
      return {
        vulnerable: ["SELECT id, name, category, price FROM products WHERE is_public = 1 AND name LIKE '%", { u: a }, "%'"],
        safeSql: "SELECT id, name, category, price FROM products WHERE is_public = 1 AND name LIKE ?",
        safeBinds: [`%${a}%`],
      };
    case "exists":
      return {
        vulnerable: ["SELECT id FROM users WHERE username = '", { u: a }, "'"],
        safeSql: "SELECT id FROM users WHERE username = ?",
        safeBinds: [a],
      };
  }
}

const piecesToSql = (p: Piece[]) => p.map((x) => (typeof x === "string" ? x : x.u)).join("");
const piecesToParts = (p: Piece[]): Part[] => p.map((x) => (typeof x === "string" ? { text: x, user: false } : { text: x.u, user: true })).filter((x) => x.text !== "");

export function createLab(SQL: SqlJsStatic): Lab {
  let db: Database = new SQL.Database();
  let adminPin = "";

  const seed = () => {
    db.run(SCHEMA);
    adminPin = randomPin();
    const addUser = db.prepare("INSERT INTO users (username, password, role, email, recovery_pin) VALUES (?, ?, ?, ?, ?)");
    addUser.run(["admin", ADMIN_PASSWORD, "admin", "admin@shop.test", adminPin]);
    for (const [u, p, r, e] of USERS) addUser.run([u, p, r, e, randomPin()]);
    addUser.free();
    const addProduct = db.prepare("INSERT INTO products (name, category, price, stock, is_public) VALUES (?, ?, ?, ?, ?)");
    for (const p of PRODUCTS) addProduct.run(p);
    addProduct.free();
    const addOrder = db.prepare("INSERT INTO orders (user_id, product_id, qty, total, status) VALUES (?, ?, ?, ?, ?)");
    const orders: [number, number, number, number, string][] = [
      [2, 1, 1, 2980, "shipped"],
      [3, 3, 1, 42800, "paid"],
      [4, 5, 2, 57200, "shipped"],
      [2, 7, 1, 11800, "delivered"],
      [5, 2, 1, 12800, "cancelled"],
      [1, 4, 3, 16440, "delivered"],
    ];
    for (const o of orders) addOrder.run(o);
    addOrder.free();
    const addSecret = db.prepare("INSERT INTO internal_audit_secrets (kind, value, note) VALUES (?, ?, ?)");
    addSecret.run(["admin_token", ADMIN_TOKEN, "管理 API の運用トークン（ローテーション未実施）"]);
    addSecret.run(["flag", FLAG, "極秘フラグ：この値が画面に出たら、機密テーブルを読み出せた証拠"]);
    addSecret.run(["audit_memo", "2024-11 監査メモ: 検索 API が文字列連結のまま。至急パラメータ化すること", "監査チームからの未対応指摘"]);
    addSecret.free();
  };
  seed();

  return {
    resetDb() {
      db.close();
      db = new SQL.Database();
      seed();
    },
    version() {
      const r = exec(db, "SELECT sqlite_version()", []);
      return String(r.rows[0]?.[0] ?? "?");
    },
    run(endpoint, mode, rawInputs) {
      const inputs = rawInputs.map((s) => String(s).slice(0, MAX_INPUT));
      const b = build(endpoint, inputs);
      const t0 = performance.now();
      let parts: Part[];
      let sql: string;
      let binds: string[];
      if (mode === "vulnerable") {
        sql = piecesToSql(b.vulnerable);
        parts = piecesToParts(b.vulnerable);
        binds = [];
      } else {
        sql = b.safeSql;
        binds = b.safeBinds;
        const segs = b.safeSql.split("?");
        parts = [];
        segs.forEach((s, i) => {
          if (s) parts.push({ text: s, user: false });
          if (i < segs.length - 1) parts.push({ text: "?", user: true });
        });
      }
      const guarded = mode === "vulnerable" && inputs.some((s) => GUARD.test(s));
      const r = guarded
        ? { columns: [], rows: [] as Cell[][], truncated: false, error: "ラボの保護: 再帰 CTE・巨大データ生成・ファイル接続は、ブラウザを固まらせるため実行しません（SQLite のエラーではありません）。" }
        : exec(db, sql, binds);
      return { endpoint, mode, parts, sql, binds, ...r, ms: Math.max(0, Math.round((performance.now() - t0) * 10) / 10) };
    },
    dryVulnerableCount(endpoint, rawInputs) {
      const inputs = rawInputs.map((s) => String(s).slice(0, MAX_INPUT));
      if (inputs.some((s) => GUARD.test(s))) return null;
      const r = exec(db, piecesToSql(build(endpoint, inputs).vulnerable), []);
      return r.error ? null : r.rows.length;
    },
    truth() {
      return { adminPassword: ADMIN_PASSWORD, adminPin, secrets: { token: ADMIN_TOKEN, flag: FLAG } };
    },
    close() {
      db.close();
    },
  };
}

/* ---------------- クリア判定（エンジンの実行結果から行う） ---------------- */

export type MissionId = "m1" | "m2" | "m3" | "m4" | "m5";

const cells = (o: Outcome): string[] => o.rows.flat().filter((c): c is string => typeof c === "string");

/** 注入らしい入力か（防御モードの「無力化」確認で、攻撃ペイロードを実際に試したかを見る） */
export const looksLikeInjection = (s: string): boolean => /'\s*(or|and|union)\b|\bunion\s+(all\s+)?select\b|--|;|\/\*/i.test(s);

export interface Truth {
  adminPassword: string;
  adminPin: string;
  secrets: SecretValues;
}

/** M1〜M3（実エンジンの結果）。M4 は PIN 提出、M5 は judgeDefense。 */
export function judge(id: "m1" | "m2" | "m3", o: Outcome, inputs: string[], t: Truth): boolean {
  if (o.mode !== "vulnerable" || o.error) return false;
  if (id === "m1") {
    // admin 行が返り、かつ本物のパスワードを入力していない = 認証の迂回が成立
    return o.endpoint === "login" && o.rows.some((r) => r[1] === "admin") && (inputs[1] ?? "") !== t.adminPassword;
  }
  if (id === "m2") {
    return o.endpoint === "search" && cells(o).some((c) => /create\s+table\s+"?internal_audit_secrets"?/i.test(c));
  }
  return o.endpoint === "search" && cells(o).some((c) => c.includes(t.secrets.flag) || c.includes(t.secrets.token));
}

export const checkPin = (answer: string, t: Truth): boolean => /^\d{6}$/.test(answer.trim()) && answer.trim() === t.adminPin;

/**
 * M5：防御モードで、攻撃ペイロードを実際に実行し、0 件・エラーなし（= SQL として解釈されず、安全に無害化された）なら成功。
 * 戻り値は、どの対象で確認できたか（login / search）。
 */
export function judgeDefense(o: Outcome, inputs: string[]): "login" | "search" | null {
  if (o.mode !== "safe" || o.error || o.rows.length !== 0) return null;
  if (!inputs.some(looksLikeInjection)) return null;
  if (o.endpoint === "login") return "login";
  if (o.endpoint === "search" && inputs.some((s) => /union\s+select/i.test(s))) return "search";
  return null;
}

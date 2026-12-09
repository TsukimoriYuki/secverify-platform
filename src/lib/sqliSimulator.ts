/**
 * Stage 3-1 用の極小 SQL シミュレーター（PostgreSQL 風）。
 *
 * 脆弱なコード:
 *   SELECT * FROM users WHERE email = '${email}' AND password_hash = '${hash}';
 * を実際に組み立て、字句解析 → WHERE 句の評価 → users テーブル照合 まで行う。
 * 「-- を含むかどうか」のような文字列判定ではなく、SQL として成立し、
 * かつ条件が真になる入力だけが認証バイパスになる。
 *
 * 対応する構文（教材として必要な範囲のみ）:
 *   文字列リテラル（'' エスケープ可）, 数値, email / password_hash 列,
 *   = <> != < > <= >=, AND / OR / NOT, TRUE / FALSE, 括弧,
 *   行コメント --, ブロックコメント, 文末の ;
 */

export const SQLI_PASSWORD_HASH_PLACEHOLDER = "sha256(入力パスワード)";

interface UserRow {
  id: string;
  email: string;
  role: string;
  password_hash: string;
}

const USERS: UserRow[] = [
  {
    id: "usr_admin_001",
    email: "admin@acmecorp.jp",
    role: "SUPER_ADMIN",
    password_hash: "$2b$12$Qm7xv0yQe9Zk3rTn5pLwUe",
  },
  {
    id: "usr_support_014",
    email: "support@acmecorp.jp",
    role: "SUPPORT",
    password_hash: "$2b$12$H1aR8cN2kV6sJ0bYw4tDXu",
  },
];

const SQL_PREFIX = "SELECT * FROM users WHERE email = '";
const SQL_MIDDLE = "' AND password_hash = '";
const SQL_SUFFIX = "';";

export type CharState = "code" | "string" | "comment";

export interface SqlSegment {
  text: string;
  state: CharState;
  /** true: 利用者の入力由来の文字 */
  fromInput: boolean;
}

export type SqliOutcome =
  | { kind: "bypass"; user: Omit<UserRow, "password_hash"> }
  | { kind: "denied" }
  | { kind: "error"; message: string };

export interface SqliAnalysis {
  sql: string;
  segments: SqlSegment[];
  /** 入力の一部が文字列リテラルの外（SQL 構文側）に出たか */
  escapedLiteral: boolean;
  /** 入力によって後続の条件がコメントアウトされたか */
  commentedOut: boolean;
  outcome: SqliOutcome;
}

type Token =
  | { t: "str"; v: string }
  | { t: "num"; v: number }
  | { t: "ident"; v: string }
  | { t: "kw"; v: string }
  | { t: "op"; v: string }
  | { t: "lp" }
  | { t: "rp" }
  | { t: "semi" };

class SqlError extends Error {}

const KEYWORDS = new Set(["SELECT", "FROM", "WHERE", "AND", "OR", "NOT", "TRUE", "FALSE"]);

/** 1文字ごとに code / string / comment を判定する（表示用） */
function classify(sql: string): { states: CharState[]; error: string | null } {
  const states: CharState[] = new Array(sql.length);
  let i = 0;
  let error: string | null = null;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'") {
      const start = i;
      i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          closed = true;
          i++;
          break;
        }
        i++;
      }
      for (let k = start; k < i; k++) states[k] = "string";
      if (!closed) error ??= "unterminated quoted string";
      continue;
    }
    if (ch === "-" && sql[i + 1] === "-") {
      for (let k = i; k < sql.length; k++) states[k] = "comment";
      break;
    }
    if (ch === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      const stop = end === -1 ? sql.length : end + 2;
      for (let k = i; k < stop; k++) states[k] = "comment";
      if (end === -1) error ??= "unterminated /* comment";
      i = stop;
      continue;
    }
    states[i] = "code";
    i++;
  }
  return { states, error };
}

function tokenize(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "-" && sql[i + 1] === "-") break;
    if (ch === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      if (end === -1) throw new SqlError("unterminated /* comment");
      i = end + 2;
      continue;
    }
    if (ch === "'") {
      let v = "";
      i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          v += "'";
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          closed = true;
          i++;
          break;
        }
        v += sql[i];
        i++;
      }
      if (!closed) throw new SqlError("unterminated quoted string");
      tokens.push({ t: "str", v });
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < sql.length && /[0-9.]/.test(sql[j])) j++;
      tokens.push({ t: "num", v: Number(sql.slice(i, j)) });
      i = j;
      continue;
    }
    if (/[\p{L}_]/u.test(ch)) {
      let j = i;
      while (j < sql.length && /[\p{L}\p{N}_]/u.test(sql[j])) j++;
      const word = sql.slice(i, j);
      const upper = word.toUpperCase();
      if (KEYWORDS.has(upper)) tokens.push({ t: "kw", v: upper });
      else tokens.push({ t: "ident", v: word.toLowerCase() });
      i = j;
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (two === "<>" || two === "!=" || two === "<=" || two === ">=") {
      tokens.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if (ch === "=" || ch === "<" || ch === ">") {
      tokens.push({ t: "op", v: ch });
      i++;
      continue;
    }
    if (ch === "*") {
      tokens.push({ t: "op", v: "*" });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ t: "lp" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ t: "rp" });
      i++;
      continue;
    }
    if (ch === ";") {
      tokens.push({ t: "semi" });
      i++;
      continue;
    }
    throw new SqlError(`syntax error at or near "${ch}"`);
  }
  return tokens;
}

type Value = string | number | boolean;

/** WHERE 句の再帰下降パーサ兼評価器（優先順位: 比較 > NOT > AND > OR） */
function evaluateWhere(tokens: Token[], row: UserRow): boolean {
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const parsePrimary = (): Value => {
    const tk = next();
    if (!tk) throw new SqlError("syntax error at end of input");
    switch (tk.t) {
      case "str":
        return tk.v;
      case "num":
        return tk.v;
      case "ident":
        if (tk.v === "email") return row.email;
        if (tk.v === "password_hash") return row.password_hash;
        throw new SqlError(`column "${tk.v}" does not exist`);
      case "kw":
        if (tk.v === "TRUE") return true;
        if (tk.v === "FALSE") return false;
        throw new SqlError(`syntax error at or near "${tk.v}"`);
      case "lp": {
        const v = parseOr();
        const close = next();
        if (!close || close.t !== "rp") throw new SqlError('syntax error: missing ")"');
        return v;
      }
      default:
        throw new SqlError("syntax error");
    }
  };

  const compare = (a: Value, op: string, b: Value): boolean => {
    const bothNum = typeof a === "number" && typeof b === "number";
    const x = bothNum ? a : String(a);
    const y = bothNum ? b : String(b);
    switch (op) {
      case "=":
        return x === y;
      case "<>":
      case "!=":
        return x !== y;
      case "<":
        return x < y;
      case ">":
        return x > y;
      case "<=":
        return x <= y;
      case ">=":
        return x >= y;
    }
    throw new SqlError(`operator does not exist: ${op}`);
  };

  const parseComparison = (): Value => {
    const left = parsePrimary();
    const tk = peek();
    if (tk && tk.t === "op" && tk.v !== "*") {
      next();
      const right = parsePrimary();
      return compare(left, tk.v, right);
    }
    return left;
  };

  const toBool = (v: Value): boolean => {
    if (typeof v === "boolean") return v;
    throw new SqlError("argument of WHERE/AND/OR must be type boolean");
  };

  const parseNot = (): Value => {
    const tk = peek();
    if (tk && tk.t === "kw" && tk.v === "NOT") {
      next();
      return !toBool(parseNot());
    }
    return parseComparison();
  };

  const parseAnd = (): Value => {
    let left = parseNot();
    while (peek()?.t === "kw" && (peek() as { v: string }).v === "AND") {
      next();
      const right = parseNot();
      left = toBool(left) && toBool(right);
    }
    return left;
  };

  function parseOr(): Value {
    let left = parseAnd();
    while (peek()?.t === "kw" && (peek() as { v: string }).v === "OR") {
      next();
      const right = parseAnd();
      left = toBool(left) || toBool(right);
    }
    return left;
  }

  const result = toBool(parseOr());
  const rest = tokens.slice(pos);
  if (rest.length > 0 && !(rest.length === 1 && rest[0].t === "semi")) {
    if (rest[0].t === "semi") {
      throw new SqlError("このデモでは ; 以降の2つ目のSQL文（スタッククエリ）は実行しません");
    }
    throw new SqlError("syntax error near the end of WHERE clause");
  }
  return result;
}

function runQuery(sql: string): SqliOutcome {
  try {
    const tokens = tokenize(sql);
    // SELECT * FROM users WHERE ...
    const whereIdx = tokens.findIndex((t) => t.t === "kw" && t.v === "WHERE");
    if (whereIdx === -1) throw new SqlError("syntax error");
    const whereTokens = tokens.slice(whereIdx + 1);
    // 全行に対して評価し、最初に一致した行でログインする（LIMIT 無しの実装を想定）
    const matched = USERS.find((row) => evaluateWhere(whereTokens, row));
    if (!matched) return { kind: "denied" };
    return {
      kind: "bypass",
      user: { id: matched.id, email: matched.email, role: matched.role },
    };
  } catch (e) {
    if (e instanceof SqlError) return { kind: "error", message: e.message };
    throw e;
  }
}

export function analyzeLogin(email: string): SqliAnalysis {
  const sql = SQL_PREFIX + email + SQL_MIDDLE + SQLI_PASSWORD_HASH_PLACEHOLDER + SQL_SUFFIX;
  const inputStart = SQL_PREFIX.length;
  const inputEnd = inputStart + email.length;
  const { states } = classify(sql);

  const segments: SqlSegment[] = [];
  for (let i = 0; i < sql.length; i++) {
    const state = states[i] ?? "code";
    const fromInput = i >= inputStart && i < inputEnd;
    const last = segments[segments.length - 1];
    if (last && last.state === state && last.fromInput === fromInput) last.text += sql[i];
    else segments.push({ text: sql[i], state, fromInput });
  }

  // テンプレート側の開きクォート直後から、対応する閉じクォートを探す。
  // それが入力の範囲内にあれば「入力が文字列リテラルの外へ脱出した」ことになる。
  let closingQuote = -1;
  for (let i = inputStart; i < sql.length; i++) {
    if (sql[i] === "'" && sql[i + 1] === "'") {
      i++;
      continue;
    }
    if (sql[i] === "'") {
      closingQuote = i;
      break;
    }
  }
  const escapedLiteral = closingQuote !== -1 && closingQuote < inputEnd;
  const commentedOut = states[inputEnd] === "comment";

  return { sql, segments, escapedLiteral, commentedOut, outcome: runQuery(sql) };
}

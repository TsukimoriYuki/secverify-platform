/**
 * Linux CLI フォレンジック実験室の、模擬シェルエンジン（純粋な TypeScript）。
 *
 *  - eval / new Function は使わない。入力は自前のトークナイザ → パイプラインの実行器で解釈する。
 *  - 読み取り専用の模擬環境：ファイルへの書き込み・外部通信・プロセス操作は一切できない（ブロックして説明を返す）。
 *  - 対応: pwd ls cd cat head tail find wc file / grep awk cut sort uniq base64 jq strings ss netstat / whoami hostname history clear help echo id date uname
 *  - 構文: 'クォート' "クォート"、パイプ |、グロブ * ? [..]、~ と $HOME 等、2>/dev/null、2>&1。
 *    未対応: ; && || バッククォート $(...) 、ファイルへのリダイレクト（理由を表示する）。
 */
import { ANSWERS } from "@/data/cliLabFs";
import type { Vfs, VNode } from "@/data/cliLabFs";

export const HOME = "/home/analyst";
export const HOSTNAME = "prod-app-01";
const MAX_OUT = 200_000;
const MAX_PATTERN = 300;

export interface OutLine {
  kind: "out" | "err";
  text: string;
}
export interface ExecResult {
  lines: OutLine[];
  clear: boolean;
  /** パイプの段数（1 = パイプなし） */
  stages: number;
}

export interface Shell {
  fs: Vfs;
  cwd: string;
  oldpwd: string;
  history: string[];
  /** 実行したコマンド行の数（空行は数えない） */
  cmdCount: number;
  /** これまでに実行したコマンド名 */
  used: Set<string>;
  /** これまでに読んだファイル（絶対パス） */
  read: Set<string>;
  /** 直近の出力（標準出力 + エラー） */
  lastOutput: string;
  children: Map<string, string[]>;
}

export function createShell(fs: Vfs): Shell {
  const children = new Map<string, string[]>();
  for (const p of fs.keys()) {
    if (p === "/") continue;
    const parent = p.slice(0, p.lastIndexOf("/")) || "/";
    const arr = children.get(parent);
    if (arr) arr.push(p);
    else children.set(parent, [p]);
  }
  for (const arr of children.values()) arr.sort();
  return { fs, cwd: HOME, oldpwd: HOME, history: [], cmdCount: 0, used: new Set(), read: new Set(), lastOutput: "", children };
}

/** プロンプトに出す作業ディレクトリ（~ 表記） */
export function promptDir(cwd: string): string {
  if (cwd === HOME) return "~";
  if (cwd.startsWith(HOME + "/")) return "~" + cwd.slice(HOME.length);
  return cwd;
}

/* ---------------- パス ---------------- */

function normalize(p: string): string {
  const out: string[] = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return "/" + out.join("/");
}
function resolvePath(sh: Shell, p: string): string {
  let q = p;
  if (q === "~") q = HOME;
  else if (q.startsWith("~/")) q = HOME + q.slice(1);
  if (!q.startsWith("/")) q = sh.cwd + "/" + q;
  return normalize(q);
}
const nameOf = (p: string) => (p === "/" ? "/" : p.slice(p.lastIndexOf("/") + 1));
const byteLen = (s: string) => new TextEncoder().encode(s).length;
const sizeOf = (n: VNode) => (n.type === "dir" ? 4096 : byteLen(n.content));

/* ---------------- トークナイザ ---------------- */

interface Tok {
  v: string;
  quoted: boolean;
  pipe?: boolean;
}
class ShellError extends Error {}

function expandVar(name: string, sh: Shell): string | null {
  switch (name) {
    case "HOME":
      return HOME;
    case "PWD":
      return sh.cwd;
    case "USER":
    case "LOGNAME":
      return "analyst";
    case "HOSTNAME":
      return HOSTNAME;
    case "OLDPWD":
      return sh.oldpwd;
    case "?":
      return "0";
    default:
      return null;
  }
}

function tokenize(line: string, sh: Shell): Tok[] {
  const toks: Tok[] = [];
  let cur = "";
  let has = false;
  let quoted = false;
  let i = 0;
  const flush = () => {
    if (has) toks.push({ v: cur, quoted });
    cur = "";
    has = false;
    quoted = false;
  };
  while (i < line.length) {
    const c = line[i];
    if (c === " " || c === "\t") {
      flush();
      i++;
    } else if (c === "'") {
      const j = line.indexOf("'", i + 1);
      if (j < 0) throw new ShellError("構文エラー: シングルクォート ' が閉じられていません");
      cur += line.slice(i + 1, j);
      has = true;
      quoted = true;
      i = j + 1;
    } else if (c === '"') {
      i++;
      let closed = false;
      while (i < line.length) {
        const d = line[i];
        if (d === '"') {
          closed = true;
          i++;
          break;
        }
        if (d === "\\" && i + 1 < line.length && '"\\$`'.includes(line[i + 1])) {
          cur += line[i + 1];
          i += 2;
        } else if (d === "$") {
          const m = /^\$(\{?)([A-Za-z_?][A-Za-z0-9_]*|\?)(\}?)/.exec(line.slice(i));
          const val = m ? expandVar(m[2], sh) : null;
          if (m && val !== null) {
            cur += val;
            i += m[0].length;
          } else {
            cur += d; // 未知の $ は、そのまま残す（awk の $1 を二重引用符で書いても壊れない）
            i++;
          }
        } else {
          cur += d;
          i++;
        }
      }
      if (!closed) throw new ShellError('構文エラー: ダブルクォート " が閉じられていません');
      has = true;
      quoted = true;
    } else if (c === "\\") {
      if (i + 1 < line.length) {
        cur += line[i + 1];
        has = true;
        i += 2;
      } else i++;
    } else if (c === "|") {
      if (line[i + 1] === "|") throw new ShellError("構文エラー: || は未対応です（パイプは | 1 本です）");
      flush();
      toks.push({ v: "|", quoted: false, pipe: true });
      i++;
    } else if (c === ";" || c === "`" || (c === "&" && !cur.endsWith(">") ) || (c === "$" && line[i + 1] === "(") || c === "<") {
      throw new ShellError(`この模擬シェルは「${c === "$" ? "$(" : c === "&" && line[i + 1] === "&" ? "&&" : c}」に対応していません。コマンドは 1 行 1 パイプラインで実行してください`);
    } else if (c === "$") {
      const m = /^\$(\{?)([A-Za-z_][A-Za-z0-9_]*|\?)(\}?)/.exec(line.slice(i));
      const val = m ? expandVar(m[2], sh) : null;
      if (m) {
        cur += val ?? "";
        has = true;
        i += m[0].length;
      } else {
        cur += c;
        has = true;
        i++;
      }
    } else if (c === "~" && !has && (i + 1 >= line.length || line[i + 1] === "/" || line[i + 1] === " ")) {
      cur += HOME;
      has = true;
      i++;
    } else {
      cur += c;
      has = true;
      i++;
    }
  }
  flush();
  return toks;
}

/* ---------------- 表示用：コマンドラインの色分け ---------------- */

export interface Seg {
  text: string;
  kind: "cmd" | "flag" | "str" | "pipe" | "plain";
}
export function highlightCommand(line: string): Seg[] {
  const segs: Seg[] = [];
  let i = 0;
  let expectCmd = true;
  while (i < line.length) {
    const c = line[i];
    if (c === " " || c === "\t") {
      let j = i;
      while (j < line.length && (line[j] === " " || line[j] === "\t")) j++;
      segs.push({ text: line.slice(i, j), kind: "plain" });
      i = j;
    } else if (c === "|") {
      segs.push({ text: "|", kind: "pipe" });
      expectCmd = true;
      i++;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < line.length && line[j] !== c) j++;
      segs.push({ text: line.slice(i, Math.min(j + 1, line.length)), kind: "str" });
      i = j + 1;
    } else {
      let j = i;
      while (j < line.length && !" \t|'\"".includes(line[j])) j++;
      const w = line.slice(i, j);
      segs.push({ text: w, kind: expectCmd ? "cmd" : w.startsWith("-") ? "flag" : "plain" });
      expectCmd = false;
      i = j;
    }
  }
  return segs;
}

/* ---------------- グロブ ---------------- */

function globToRegex(p: string, ci = false): RegExp {
  let re = "^";
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "*") re += ".*";
    else if (c === "?") re += ".";
    else if (c === "[") {
      const j = p.indexOf("]", i + 1);
      if (j > i + 1) {
        re += "[" + p.slice(i + 1, j).replace(/^!/, "^").replace(/\\/g, "\\\\") + "]";
        i = j;
      } else re += "\\[";
    } else re += c.replace(/[.+^${}()|\\/]/g, "\\$&");
  }
  return new RegExp(re + "$", ci ? "i" : "");
}

function expandGlob(sh: Shell, word: string): string[] {
  if (!/[*?[]/.test(word)) return [word];
  const abs = word.startsWith("/");
  const segs = word.split("/").filter((s, i) => s !== "" || i === 0);
  let bases: string[] = [abs ? "/" : sh.cwd];
  let prefixes: string[] = [abs ? "/" : ""];
  for (const seg of segs.filter((s) => s !== "")) {
    const nb: string[] = [];
    const np: string[] = [];
    for (let k = 0; k < bases.length; k++) {
      if (!/[*?[]/.test(seg)) {
        const cand = normalize(bases[k] + "/" + seg);
        if (sh.fs.has(cand)) {
          nb.push(cand);
          np.push(prefixes[k] + seg + "/");
        }
        continue;
      }
      const re = globToRegex(seg);
      for (const child of sh.children.get(bases[k]) ?? []) {
        const nm = nameOf(child);
        if (nm.startsWith(".") && !seg.startsWith(".")) continue;
        if (re.test(nm)) {
          nb.push(child);
          np.push(prefixes[k] + nm + "/");
        }
      }
    }
    bases = nb;
    prefixes = np;
  }
  const res = prefixes.map((p) => p.replace(/\/$/, "") || "/").sort();
  return res.length ? res : [word];
}

/* ---------------- コマンド共通 ---------------- */

interface Res {
  out: string;
  err?: string;
  code: number;
}
interface Ctx {
  sh: Shell;
  args: string[];
  stdin: string | null;
  name: string;
}
type Cmd = (c: Ctx) => Res;

const ok = (out: string): Res => ({ out, code: 0 });
const fail = (err: string, code = 1): Res => ({ out: "", err, code });

function readFileText(sh: Shell, arg: string, cmd: string): { text: string } | { error: string } {
  const p = resolvePath(sh, arg);
  const n = sh.fs.get(p);
  if (!n) return { error: `${cmd}: ${arg}: No such file or directory` };
  if (n.type === "dir") return { error: `${cmd}: ${arg}: Is a directory` };
  if (n.restricted) return { error: `${cmd}: ${arg}: Permission denied` };
  sh.read.add(p);
  return { text: n.content };
}

/** ファイル引数（なければ標準入力）から、(名前, 本文) の一覧を作る */
function inputs(c: Ctx, files: string[]): { items: { name: string; text: string }[]; err: string } {
  if (files.length === 0) {
    if (c.stdin === null) return { items: [], err: `${c.name}: 入力がありません（ファイルを指定するか、パイプで渡してください）` };
    return { items: [{ name: "(standard input)", text: c.stdin }], err: "" };
  }
  const items: { name: string; text: string }[] = [];
  const errs: string[] = [];
  for (const f of files) {
    if (f === "-" && c.stdin !== null) {
      items.push({ name: "-", text: c.stdin });
      continue;
    }
    const r = readFileText(c.sh, f, c.name);
    if ("error" in r) errs.push(r.error);
    else items.push({ name: f, text: r.text });
  }
  return { items, err: errs.join("\n") };
}

const splitLines = (s: string): string[] => {
  if (s === "") return [];
  const a = s.split("\n");
  if (a[a.length - 1] === "") a.pop();
  return a;
};
const joinLines = (a: string[]): string => (a.length ? a.join("\n") + "\n" : "");

/** 短いオプション（-inE など）と、値付きオプションの取り出し */
function parseOpts(args: string[], withValue: string[] = []): { flags: Set<string>; vals: Record<string, string>; rest: string[] } {
  const flags = new Set<string>();
  const vals: Record<string, string> = {};
  const rest: string[] = [];
  let i = 0;
  let endOpts = false;
  while (i < args.length) {
    const a = args[i];
    if (!endOpts && a === "--") {
      endOpts = true;
      i++;
      continue;
    }
    if (!endOpts && a.startsWith("--") && a.length > 2) {
      const [k, v] = a.slice(2).split("=");
      if (withValue.includes(k) && v === undefined) {
        vals[k] = args[++i] ?? "";
      } else if (v !== undefined) vals[k] = v;
      else flags.add(k);
      i++;
      continue;
    }
    if (!endOpts && a.startsWith("-") && a.length > 1 && !/^-\d+$/.test(a)) {
      const body = a.slice(1);
      for (let k = 0; k < body.length; k++) {
        const ch = body[k];
        if (withValue.includes(ch)) {
          const tail = body.slice(k + 1);
          vals[ch] = tail !== "" ? tail : (args[++i] ?? "");
          break;
        }
        flags.add(ch);
      }
      i++;
      continue;
    }
    rest.push(a);
    i++;
  }
  return { flags, vals, rest };
}

/* ---------------- 正規表現（grep 用 BRE/ERE → JS） ---------------- */

const POSIX: Record<string, string> = { digit: "0-9", alpha: "A-Za-z", alnum: "A-Za-z0-9", upper: "A-Z", lower: "a-z", space: "\\s", punct: "!-\\/:-@\\[-`{-~", xdigit: "0-9A-Fa-f", blank: " \\t" };

function toJsRegex(pat: string, mode: "bre" | "ere" | "fixed", ci: boolean, global = false): RegExp {
  if (pat.length > MAX_PATTERN) throw new Error("パターンが長すぎます");
  let src = "";
  if (mode === "fixed") src = pat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  else {
    for (let i = 0; i < pat.length; i++) {
      const c = pat[i];
      if (c === "[") {
        let j = i + 1;
        if (pat[j] === "^") j++;
        if (pat[j] === "]") j++;
        while (j < pat.length && pat[j] !== "]") {
          if (pat[j] === "[" && pat[j + 1] === ":") {
            const e = pat.indexOf(":]", j + 2);
            if (e > 0) j = e + 2;
            else j++;
          } else j++;
        }
        let cls = pat.slice(i, j + 1).replace(/\[:(\w+):\]/g, (_m, n: string) => POSIX[n] ?? "");
        cls = cls.replace(/\\(?!\\)/g, "\\\\");
        src += cls;
        i = j;
      } else if (c === "\\" && i + 1 < pat.length) {
        const d = pat[i + 1];
        i++;
        if (mode === "bre" && "(){}|+?".includes(d)) src += d;
        else if (d === "<" || d === ">") src += "\\b";
        else src += "\\" + d;
      } else if (mode === "bre" && "(){}|+?".includes(c)) src += "\\" + c;
      else src += c;
    }
  }
  return new RegExp(src, (ci ? "i" : "") + (global ? "g" : ""));
}

/* ---------------- ls ---------------- */

const lsKey = (n: string) => n.replace(/^\./, "").toLowerCase();

function lsLong(sh: Shell, entries: { name: string; node: VNode }[]): string[] {
  const sizes = entries.map((e) => String(sizeOf(e.node)));
  const w = Math.max(1, ...sizes.map((s) => s.length));
  return entries.map((e, i) => {
    const t = e.node.type === "dir" ? "d" : "-";
    return `${t}${e.node.perm} ${e.node.type === "dir" ? 2 : 1} ${e.node.owner.padEnd(8)} ${e.node.group.padEnd(8)} ${sizes[i].padStart(w)} ${e.node.mtime} ${e.name}`;
  });
}

const cmdLs: Cmd = (c) => {
  const o = parseOpts(c.args);
  const all = o.flags.has("a");
  const almost = o.flags.has("A");
  const long = o.flags.has("l");
  const targets = o.rest.length ? o.rest : ["."];
  const outs: string[] = [];
  const errs: string[] = [];
  targets.forEach((t, ti) => {
    const p = resolvePath(c.sh, t);
    const n = c.sh.fs.get(p);
    if (!n) {
      errs.push(`ls: cannot access '${t}': No such file or directory`);
      return;
    }
    if (n.restricted) {
      errs.push(`ls: cannot open directory '${t}': Permission denied`);
      return;
    }
    if (n.type === "file") {
      outs.push(...(long ? lsLong(c.sh, [{ name: t, node: n }]) : [t]));
      return;
    }
    if (targets.length > 1) outs.push((ti > 0 ? "\n" : "") + t + ":");
    let ents = (c.sh.children.get(p) ?? []).map((cp) => ({ name: nameOf(cp), node: c.sh.fs.get(cp)! }));
    if (!all && !almost) ents = ents.filter((e) => !e.name.startsWith("."));
    ents.sort((a, b) => (lsKey(a.name) < lsKey(b.name) ? -1 : lsKey(a.name) > lsKey(b.name) ? 1 : a.name < b.name ? -1 : 1));
    if (all) {
      const parent = c.sh.fs.get(normalize(p + "/.."))!;
      ents = [{ name: ".", node: n }, { name: "..", node: parent }, ...ents];
    }
    if (long) {
      const total = ents.reduce((s, e) => s + (e.node.type === "dir" ? 4 : Math.max(4, Math.ceil(sizeOf(e.node) / 4096) * 4)), 0);
      outs.push(`total ${total}`, ...lsLong(c.sh, ents));
    } else outs.push(ents.map((e) => e.name).join("  "));
  });
  return { out: outs.length ? outs.join("\n") + "\n" : "", err: errs.join("\n"), code: errs.length ? 2 : 0 };
};

const cmdCd: Cmd = (c) => {
  const arg = c.args[0] ?? "~";
  const target = arg === "-" ? c.sh.oldpwd : arg;
  const p = resolvePath(c.sh, target);
  const n = c.sh.fs.get(p);
  if (!n) return fail(`bash: cd: ${arg}: No such file or directory`);
  if (n.type !== "dir") return fail(`bash: cd: ${arg}: Not a directory`);
  if (n.restricted) return fail(`bash: cd: ${arg}: Permission denied`);
  c.sh.oldpwd = c.sh.cwd;
  c.sh.cwd = p;
  return ok(arg === "-" ? p + "\n" : "");
};

const cmdCat: Cmd = (c) => {
  const o = parseOpts(c.args);
  const r = inputs(c, o.rest);
  let text = r.items.map((i) => i.text).join("");
  if (o.flags.has("n")) {
    const ls = splitLines(text);
    text = joinLines(ls.map((l, i) => `${String(i + 1).padStart(6)}\t${l}`));
  }
  return { out: text, err: r.err, code: r.err ? 1 : 0 };
};

function headTail(c: Ctx, tail: boolean): Res {
  let n = 10;
  let plus = false;
  const rest: string[] = [];
  const a = c.args;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x === "-n" || x === "--lines") {
      const v = a[++i] ?? "";
      if (tail && v.startsWith("+")) plus = true;
      n = parseInt(v.replace(/^\+/, ""), 10);
    } else if (/^-n./.test(x)) {
      const v = x.slice(2);
      if (tail && v.startsWith("+")) plus = true;
      n = parseInt(v.replace(/^\+/, ""), 10);
    } else if (/^-\d+$/.test(x)) n = parseInt(x.slice(1), 10);
    else rest.push(x);
  }
  if (!Number.isFinite(n) || n < 0) return fail(`${c.name}: invalid number of lines`);
  const r = inputs(c, rest);
  const parts: string[] = [];
  r.items.forEach((it, idx) => {
    const ls = splitLines(it.text);
    const sel = tail ? (plus ? ls.slice(Math.max(0, n - 1)) : n === 0 ? [] : ls.slice(-n)) : ls.slice(0, n);
    if (r.items.length > 1) parts.push((idx ? "\n" : "") + `==> ${it.name} <==\n`);
    parts.push(joinLines(sel));
  });
  return { out: parts.join(""), err: r.err, code: r.err ? 1 : 0 };
}

const cmdFind: Cmd = (c) => {
  const a = c.args;
  const starts: string[] = [];
  let i = 0;
  while (i < a.length && !a[i].startsWith("-") && a[i] !== "(" && a[i] !== "!") starts.push(a[i++]);
  if (starts.length === 0) starts.push(".");
  let name: RegExp | null = null;
  let type = "";
  let maxdepth = Infinity;
  let mindepth = 0;
  let user = "";
  let pathRe: RegExp | null = null;
  for (; i < a.length; i++) {
    const x = a[i];
    if (x === "-name") name = globToRegex(a[++i] ?? "");
    else if (x === "-iname") name = globToRegex(a[++i] ?? "", true);
    else if (x === "-path") pathRe = globToRegex(a[++i] ?? "");
    else if (x === "-type") type = a[++i] ?? "";
    else if (x === "-maxdepth") maxdepth = parseInt(a[++i] ?? "", 10);
    else if (x === "-mindepth") mindepth = parseInt(a[++i] ?? "", 10);
    else if (x === "-user") user = a[++i] ?? "";
    else if (x === "-print") continue;
    else return fail(`find: 未対応の式です: ${x}（対応: -name -iname -path -type -maxdepth -mindepth -user）`);
  }
  const out: string[] = [];
  const errs: string[] = [];
  const walk = (abs: string, shown: string, depth: number) => {
    const n = c.sh.fs.get(abs);
    if (!n) return;
    if (n.restricted && n.type === "dir") {
      errs.push(`find: '${shown}': Permission denied`);
      return;
    }
    const matches =
      depth >= mindepth &&
      (!name || name.test(nameOf(abs))) &&
      (!pathRe || pathRe.test(shown)) &&
      (!type || (type === "f" && n.type === "file") || (type === "d" && n.type === "dir")) &&
      (!user || n.owner === user);
    if (matches) out.push(shown);
    if (n.type === "dir" && depth < maxdepth) for (const ch of c.sh.children.get(abs) ?? []) walk(ch, (shown === "/" ? "" : shown) + "/" + nameOf(ch), depth + 1);
  };
  for (const s of starts) {
    const abs = resolvePath(c.sh, s);
    if (!c.sh.fs.has(abs)) {
      errs.push(`find: '${s}': No such file or directory`);
      continue;
    }
    walk(abs, s, 0);
  }
  return { out: joinLines(out), err: errs.join("\n"), code: errs.length ? 1 : 0 };
};

const cmdWc: Cmd = (c) => {
  const o = parseOpts(c.args);
  const r = inputs(c, o.rest);
  const useL = o.flags.has("l");
  const useW = o.flags.has("w");
  const useC = o.flags.has("c") || o.flags.has("m");
  const any = useL || useW || useC;
  const counts = r.items.map((it) => ({
    name: it.name,
    l: (it.text.match(/\n/g) ?? []).length,
    w: it.text.split(/\s+/).filter(Boolean).length,
    c: byteLen(it.text),
  }));
  if (counts.length > 1) counts.push({ name: "total", l: counts.reduce((s, x) => s + x.l, 0), w: counts.reduce((s, x) => s + x.w, 0), c: counts.reduce((s, x) => s + x.c, 0) });
  const colsOf = (x: { l: number; w: number; c: number }) => {
    const cols: number[] = [];
    if (!any || useL) cols.push(x.l);
    if (!any || useW) cols.push(x.w);
    if (!any || useC) cols.push(x.c);
    return cols;
  };
  const width = Math.max(1, ...counts.flatMap((x) => colsOf(x).map((n) => String(n).length)));
  const lines = counts.map((x) => {
    const nums = colsOf(x).map((n) => String(n).padStart(width)).join(" ");
    return o.rest.length > 0 || counts.length > 1 ? `${nums} ${x.name}` : nums;
  });
  return { out: joinLines(lines), err: r.err, code: r.err ? 1 : 0 };
};

const cmdFile: Cmd = (c) => {
  if (c.args.length === 0) return fail("Usage: file [-bhi] FILE...");
  const lines = c.args
    .filter((a) => !a.startsWith("-"))
    .map((a) => {
      const p = resolvePath(c.sh, a);
      const n = c.sh.fs.get(p);
      if (!n) return `${a}: cannot open \`${a}' (No such file or directory)`;
      if (n.type === "dir") return `${a}: directory`;
      if (n.restricted) return `${a}: regular file, no read permission`;
      c.sh.read.add(p);
      const t = n.content;
      let d: string;
      if (t === "") d = "empty";
      else if (t.startsWith("\u0089PNG")) d = "PNG image data, 1024 x 1024, 8-bit/color RGBA, non-interlaced";
      else if (t.startsWith("%PDF-")) d = "PDF document, version 1.4";
      else if (t.startsWith("<?php") || a.endsWith(".php")) d = "PHP script, ASCII text";
      else if (t.startsWith("#!")) d = "Bourne-Again shell script, ASCII text executable";
      else if (/\.json$/.test(a)) d = "JSON text data";
      else if (/[^\x00-\x7f]/.test(t)) d = "Unicode text, UTF-8 text";
      else d = "ASCII text";
      return `${a}: ${d}`;
    });
  return ok(joinLines(lines));
};

/* ---------------- grep ---------------- */

const cmdGrep: Cmd = (c) => {
  const o = parseOpts(c.args, ["e", "m", "A", "B", "C"]);
  const f = o.flags;
  const ci = f.has("i");
  const invert = f.has("v");
  const mode = f.has("F") ? "fixed" : f.has("E") || f.has("P") ? "ere" : "bre";
  const rec = f.has("r") || f.has("R");
  let pat: string;
  let files = o.rest;
  if (o.vals.e !== undefined) pat = o.vals.e;
  else {
    if (files.length === 0) return fail("Usage: grep [OPTION]... PATTERNS [FILE]...", 2);
    pat = files[0];
    files = files.slice(1);
  }
  let re: RegExp;
  try {
    re = toJsRegex(pat, mode, ci);
  } catch {
    return fail(`grep: Invalid regular expression`, 2);
  }
  const maxCount = o.vals.m ? parseInt(o.vals.m, 10) : Infinity;
  // 対象ファイルの集合
  let targets: { name: string; text: string }[] = [];
  let err = "";
  if (files.length === 0 && !rec) {
    const r = inputs(c, []);
    if (r.err) return fail(r.err, 2);
    targets = r.items;
  } else {
    const roots = files.length ? files : ["."];
    const errs: string[] = [];
    const addFile = (display: string, p: string) => {
      const n = c.sh.fs.get(p)!;
      if (n.restricted) {
        errs.push(`grep: ${display}: Permission denied`);
        return;
      }
      c.sh.read.add(p);
      targets.push({ name: display, text: n.content });
    };
    const walk = (display: string, p: string) => {
      const n = c.sh.fs.get(p);
      if (!n) return;
      if (n.type === "file") return addFile(display, p);
      if (n.restricted) {
        errs.push(`grep: ${display}: Permission denied`);
        return;
      }
      for (const ch of c.sh.children.get(p) ?? []) walk((display === "." ? "." : display.replace(/\/$/, "")) + "/" + nameOf(ch), ch);
    };
    for (const fl of roots) {
      const p = resolvePath(c.sh, fl);
      const n = c.sh.fs.get(p);
      if (!n) errs.push(`grep: ${fl}: No such file or directory`);
      else if (n.type === "dir") {
        if (rec) walk(fl, p);
        else errs.push(`grep: ${fl}: Is a directory`);
      } else addFile(fl, p);
    }
    err = errs.join("\n");
  }
  const multi = (files.length > 1 || rec) && !f.has("h");
  const out: string[] = [];
  let anyMatch = false;
  for (const t of targets) {
    const ls = splitLines(t.text);
    let cnt = 0;
    const lines: string[] = [];
    for (let idx = 0; idx < ls.length && cnt < maxCount; idx++) {
      const m = re.test(ls[idx]);
      if (m === invert) continue;
      cnt++;
      anyMatch = true;
      if (f.has("o") && !invert) {
        const g = toJsRegex(pat, mode, ci, true);
        for (const mm of ls[idx].matchAll(g)) if (mm[0] !== "") lines.push((multi ? t.name + ":" : "") + (f.has("n") ? `${idx + 1}:` : "") + mm[0]);
      } else lines.push((multi ? t.name + ":" : "") + (f.has("n") ? `${idx + 1}:` : "") + ls[idx]);
    }
    if (f.has("l")) {
      if (cnt > 0) out.push(t.name);
    } else if (f.has("c")) out.push((multi ? t.name + ":" : "") + cnt);
    else out.push(...lines);
  }
  return { out: joinLines(out), err, code: anyMatch ? 0 : 1 };
};

/* ---------------- awk（小さな実装） ---------------- */

type AV = string | number;
type ATok = { t: "num" | "str" | "re" | "name" | "p" | "eof"; v: string };

function awkLex(src: string): ATok[] {
  const toks: ATok[] = [];
  let i = 0;
  const prevOperand = () => {
    const p = toks[toks.length - 1];
    return !!p && (p.t === "num" || p.t === "str" || p.t === "name" || (p.t === "p" && (p.v === ")" || p.v === "]")));
  };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "#") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (/[0-9.]/.test(c) && !(c === "." && !/[0-9]/.test(src[i + 1] ?? ""))) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i))!;
      toks.push({ t: "num", v: m[0] });
      i += m[0].length;
    } else if (c === '"') {
      let s = "";
      i++;
      while (i < src.length && src[i] !== '"') {
        if (src[i] === "\\" && i + 1 < src.length) {
          const d = src[i + 1];
          s += d === "n" ? "\n" : d === "t" ? "\t" : d;
          i += 2;
        } else s += src[i++];
      }
      if (i >= src.length) throw new Error("awk: 文字列が閉じられていません");
      i++;
      toks.push({ t: "str", v: s });
    } else if (c === "/" && !prevOperand()) {
      let s = "";
      i++;
      while (i < src.length && src[i] !== "/") {
        if (src[i] === "\\" && i + 1 < src.length) {
          s += src[i] + src[i + 1];
          i += 2;
        } else s += src[i++];
      }
      if (i >= src.length) throw new Error("awk: 正規表現が閉じられていません");
      i++;
      toks.push({ t: "re", v: s });
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      toks.push({ t: "name", v: m[0] });
      i += m[0].length;
    } else {
      const two = src.slice(i, i + 2);
      if (["==", "!=", "<=", ">=", "&&", "||", "++", "--", "+=", "-=", "*=", "/=", "%=", "!~"].includes(two)) {
        toks.push({ t: "p", v: two });
        i += 2;
      } else {
        toks.push({ t: "p", v: c });
        i++;
      }
    }
  }
  toks.push({ t: "eof", v: "" });
  return toks;
}

interface AwkState {
  vars: Map<string, AV>;
  arrays: Map<string, Map<string, AV>>;
  fields: string[];
  line: string;
  NR: number;
  FS: string;
  out: string[];
}
type AExpr = (s: AwkState) => AV;
type AStmt = (s: AwkState) => "next" | "exit" | void;

const numLike = (v: AV) => typeof v === "number" || /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(v);
const toNum = (v: AV): number => (typeof v === "number" ? v : parseFloat(v) || 0);
const toStr = (v: AV): string => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(6)))) : v);

function splitFields(line: string, FS: string): string[] {
  if (FS === " ") return line.split(/[ \t]+/).filter((x) => x !== "");
  if (FS.length === 1 && !/[.*+?^${}()|[\]\\]/.test(FS)) return line === "" ? [] : line.split(FS);
  try {
    return line === "" ? [] : line.split(new RegExp(FS.length === 1 ? "\\" + FS : FS));
  } catch {
    return line.split(FS);
  }
}

function awkFormat(fmt: string, args: AV[]): string {
  let ai = 0;
  return fmt.replace(/%([-0 +#]*)(\d+)?(?:\.(\d+))?([sdifcxo%])/g, (_m, flags: string, w: string | undefined, p: string | undefined, conv: string) => {
    if (conv === "%") return "%";
    const a = args[ai++] ?? "";
    let s: string;
    if (conv === "d" || conv === "i") s = String(Math.trunc(toNum(a)));
    else if (conv === "f") s = toNum(a).toFixed(p ? parseInt(p, 10) : 6);
    else if (conv === "x") s = Math.trunc(toNum(a)).toString(16);
    else if (conv === "o") s = Math.trunc(toNum(a)).toString(8);
    else if (conv === "c") s = typeof a === "number" ? String.fromCharCode(a) : toStr(a)[0] ?? "";
    else s = p ? toStr(a).slice(0, parseInt(p, 10)) : toStr(a);
    const width = w ? parseInt(w, 10) : 0;
    if (flags.includes("-")) return s.padEnd(width);
    return s.padStart(width, flags.includes("0") && conv !== "s" ? "0" : " ");
  });
}

function compileAwk(prog: string): { begin: AStmt[]; rules: { pat: AExpr | null; body: AStmt[] | null }[]; end: AStmt[] } {
  const toks = awkLex(prog);
  let pos = 0;
  const peek = () => toks[pos];
  const eat = (v?: string) => {
    const t = toks[pos];
    if (v !== undefined && !(t.t === "p" && t.v === v) && !(t.t === "name" && t.v === v)) throw new Error(`awk: 構文エラー（'${v}' が必要です）`);
    pos++;
    return t;
  };
  const isP = (v: string) => peek().t === "p" && peek().v === v;
  const isName = (v: string) => peek().t === "name" && peek().v === v;

  const parsePrimary = (): AExpr => {
    const t = peek();
    if (t.t === "num") {
      pos++;
      const n = parseFloat(t.v);
      return () => n;
    }
    if (t.t === "str") {
      pos++;
      return () => t.v;
    }
    if (t.t === "re") {
      pos++;
      const re = new RegExp(t.v);
      return (s) => (re.test(s.line) ? 1 : 0);
    }
    if (isP("$")) {
      pos++;
      const idx = parsePrimary();
      return (s) => {
        const n = Math.trunc(toNum(idx(s)));
        return n === 0 ? s.line : (s.fields[n - 1] ?? "");
      };
    }
    if (isP("(")) {
      pos++;
      const e = parseExpr();
      eat(")");
      return e;
    }
    if (isP("-")) {
      pos++;
      const e = parsePrimary();
      return (s) => -toNum(e(s));
    }
    if (isP("!")) {
      pos++;
      const e = parsePrimary();
      return (s) => (truthy(e(s)) ? 0 : 1);
    }
    if (t.t === "name") {
      pos++;
      const nm = t.v;
      if (isP("(")) {
        pos++;
        const args: AExpr[] = [];
        if (!isP(")")) {
          args.push(parseExpr());
          while (isP(",")) {
            pos++;
            args.push(parseExpr());
          }
        }
        eat(")");
        return (s) => {
          const v = args.map((a) => a(s));
          switch (nm) {
            case "length":
              return v.length ? toStr(v[0]).length : s.line.length;
            case "tolower":
              return toStr(v[0] ?? "").toLowerCase();
            case "toupper":
              return toStr(v[0] ?? "").toUpperCase();
            case "int":
              return Math.trunc(toNum(v[0] ?? 0));
            case "index":
              return toStr(v[0] ?? "").indexOf(toStr(v[1] ?? "")) + 1;
            case "substr": {
              const str = toStr(v[0] ?? "");
              const m = Math.max(1, Math.trunc(toNum(v[1] ?? 1)));
              return v.length > 2 ? str.substr(m - 1, Math.max(0, Math.trunc(toNum(v[2])))) : str.slice(m - 1);
            }
            case "sprintf":
              return awkFormat(toStr(v[0] ?? ""), v.slice(1));
            default:
              throw new Error(`awk: 未対応の関数: ${nm}`);
          }
        };
      }
      if (isP("[")) {
        pos++;
        const k = parseExpr();
        eat("]");
        return (s) => s.arrays.get(nm)?.get(toStr(k(s))) ?? "";
      }
      return (s) => {
        if (nm === "NR") return s.NR;
        if (nm === "NF") return s.fields.length;
        if (nm === "FS") return s.FS;
        return s.vars.get(nm) ?? "";
      };
    }
    throw new Error("awk: 構文エラー");
  };
  const truthy = (v: AV) => (typeof v === "number" ? v !== 0 : v !== "" && !(numLike(v) && parseFloat(v) === 0));
  const parsePostfix = (): AExpr => {
    const start = pos;
    const e = parsePrimary();
    if ((isP("++") || isP("--")) && (toks[start].t === "name" || (toks[start].t === "p" && toks[start].v === "$"))) {
      const d = peek().v === "++" ? 1 : -1;
      pos++;
      const set = lvalueSetter(start);
      return (s) => {
        const old = toNum(e(s));
        set(s, old + d);
        return old;
      };
    }
    return e;
  };
  const lvalueSetter = (start: number): ((s: AwkState, v: AV) => void) => {
    const save = pos;
    pos = start;
    const t = peek();
    let setter: (s: AwkState, v: AV) => void;
    if (t.t === "name") {
      pos++;
      const nm = t.v;
      if (isP("[")) {
        pos++;
        const k = parseExpr();
        eat("]");
        setter = (s, v) => {
          let a = s.arrays.get(nm);
          if (!a) s.arrays.set(nm, (a = new Map()));
          a.set(toStr(k(s)), v);
        };
      } else
        setter = (s, v) => {
          if (nm === "FS") s.FS = toStr(v);
          else s.vars.set(nm, v);
        };
    } else if (isP("$")) {
      pos++;
      const idx = parsePrimary();
      setter = (s, v) => {
        const n = Math.trunc(toNum(idx(s)));
        if (n === 0) {
          s.line = toStr(v);
          s.fields = splitFields(s.line, s.FS);
        } else {
          while (s.fields.length < n) s.fields.push("");
          s.fields[n - 1] = toStr(v);
          s.line = s.fields.join(" ");
        }
      };
    } else throw new Error("awk: 代入できない対象です");
    pos = save;
    return setter;
  };
  const parseMul = (): AExpr => {
    let l = parsePostfix();
    while (isP("*") || isP("/") || isP("%")) {
      const op = eat().v;
      const r = parsePostfix();
      const a = l;
      l = (s) => {
        const x = toNum(a(s));
        const y = toNum(r(s));
        return op === "*" ? x * y : op === "/" ? (y === 0 ? 0 : x / y) : y === 0 ? 0 : x % y;
      };
    }
    return l;
  };
  const parseAdd = (): AExpr => {
    let l = parseMul();
    while (isP("+") || isP("-")) {
      const op = eat().v;
      const r = parseMul();
      const a = l;
      l = (s) => (op === "+" ? toNum(a(s)) + toNum(r(s)) : toNum(a(s)) - toNum(r(s)));
    }
    return l;
  };
  const startsOperand = () => {
    const t = peek();
    return t.t === "num" || t.t === "str" || (t.t === "name" && !["in", "BEGIN", "END", "if", "else", "for", "print", "printf", "next", "exit"].includes(t.v)) || (t.t === "p" && (t.v === "$" || t.v === "(" || t.v === "!"));
  };
  const parseConcat = (): AExpr => {
    let l = parseAdd();
    while (startsOperand()) {
      const r = parseAdd();
      const a = l;
      l = (s) => toStr(a(s)) + toStr(r(s));
    }
    return l;
  };
  const parseCmp = (): AExpr => {
    const l = parseConcat();
    const t = peek();
    if (t.t === "p" && ["<", "<=", "==", "!=", ">", ">="].includes(t.v)) {
      pos++;
      const r = parseConcat();
      return (s) => {
        const x = l(s);
        const y = r(s);
        let c: number;
        if (numLike(x) && numLike(y)) c = toNum(x) - toNum(y);
        else c = toStr(x) < toStr(y) ? -1 : toStr(x) > toStr(y) ? 1 : 0;
        return (t.v === "<" ? c < 0 : t.v === "<=" ? c <= 0 : t.v === "==" ? c === 0 : t.v === "!=" ? c !== 0 : t.v === ">" ? c > 0 : c >= 0) ? 1 : 0;
      };
    }
    if ((t.t === "p" && (t.v === "~" || t.v === "!~"))) {
      pos++;
      const neg = t.v === "!~";
      const rt = peek();
      if (rt.t === "re") {
        pos++;
        const re = new RegExp(rt.v);
        return (s) => (re.test(toStr(l(s))) !== neg ? 1 : 0);
      }
      const r = parseConcat();
      return (s) => (new RegExp(toStr(r(s))).test(toStr(l(s))) !== neg ? 1 : 0);
    }
    return l;
  };
  const parseAnd = (): AExpr => {
    let l = parseCmp();
    while (isP("&&")) {
      pos++;
      const r = parseCmp();
      const a = l;
      l = (s) => (truthy(a(s)) && truthy(r(s)) ? 1 : 0);
    }
    return l;
  };
  const parseOr = (): AExpr => {
    let l = parseAnd();
    while (isP("||")) {
      pos++;
      const r = parseAnd();
      const a = l;
      l = (s) => (truthy(a(s)) || truthy(r(s)) ? 1 : 0);
    }
    return l;
  };
  function parseExpr(): AExpr {
    // 代入（左辺が name / name[...] / $expr）
    const start = pos;
    const t = peek();
    if (t.t === "name" || (t.t === "p" && t.v === "$")) {
      const save = pos;
      try {
        const probe = parsePrimary();
        void probe;
        const o = peek();
        if (o.t === "p" && ["=", "+=", "-=", "*=", "/=", "%="].includes(o.v)) {
          pos++;
          const rhs = parseExpr();
          const cur = (() => {
            const p2 = pos;
            pos = start;
            const e = parsePrimary();
            pos = p2;
            return e;
          })();
          const set = lvalueSetter(start);
          return (s) => {
            let v: AV;
            if (o.v === "=") v = rhs(s);
            else {
              const a = toNum(cur(s));
              const b = toNum(rhs(s));
              v = o.v === "+=" ? a + b : o.v === "-=" ? a - b : o.v === "*=" ? a * b : o.v === "/=" ? (b === 0 ? 0 : a / b) : b === 0 ? 0 : a % b;
            }
            set(s, v);
            return v;
          };
        }
      } catch {
        /* 代入ではない */
      }
      pos = save;
    }
    return parseOr();
  }
  const parseStmt = (): AStmt => {
    if (isP("{")) return parseBlockStmt();
    if (isName("print") || isName("printf")) {
      const isF = peek().v === "printf";
      pos++;
      const args: AExpr[] = [];
      if (!isP(";") && !isP("}") && peek().t !== "eof") {
        args.push(parseExpr());
        while (isP(",")) {
          pos++;
          args.push(parseExpr());
        }
      }
      return (s) => {
        if (isF) s.out.push(awkFormat(toStr(args[0]?.(s) ?? ""), args.slice(1).map((a) => a(s))));
        else s.out.push((args.length ? args.map((a) => toStr(a(s))).join(" ") : s.line) + "\n");
      };
    }
    if (isName("if")) {
      pos++;
      eat("(");
      const cond = parseExpr();
      eat(")");
      const th = parseStmt();
      if (isP(";")) pos++;
      let el: AStmt | null = null;
      if (isName("else")) {
        pos++;
        el = parseStmt();
      }
      return (s) => (truthy(cond(s)) ? th(s) : el ? el(s) : undefined);
    }
    if (isName("for")) {
      pos++;
      eat("(");
      const v = eat().v;
      eat("in");
      const arr = eat().v;
      eat(")");
      const body = parseStmt();
      return (s) => {
        for (const k of [...(s.arrays.get(arr)?.keys() ?? [])]) {
          s.vars.set(v, k);
          const r = body(s);
          if (r) return r;
        }
      };
    }
    if (isName("next")) {
      pos++;
      return () => "next";
    }
    if (isName("exit")) {
      pos++;
      return () => "exit";
    }
    const e = parseExpr();
    return (s) => {
      e(s);
    };
  };
  const parseBlockStmt = (): AStmt => {
    const body = parseBlock();
    return (s) => {
      for (const st of body) {
        const r = st(s);
        if (r) return r;
      }
    };
  };
  const parseBlock = (): AStmt[] => {
    eat("{");
    const stmts: AStmt[] = [];
    while (!isP("}")) {
      if (peek().t === "eof") throw new Error("awk: '}' が必要です");
      if (isP(";")) {
        pos++;
        continue;
      }
      stmts.push(parseStmt());
    }
    eat("}");
    return stmts;
  };
  const begin: AStmt[] = [];
  const end: AStmt[] = [];
  const rules: { pat: AExpr | null; body: AStmt[] | null }[] = [];
  while (peek().t !== "eof") {
    if (isP(";")) {
      pos++;
      continue;
    }
    if (isName("BEGIN")) {
      pos++;
      begin.push(...parseBlock());
    } else if (isName("END")) {
      pos++;
      end.push(...parseBlock());
    } else if (isP("{")) rules.push({ pat: null, body: parseBlock() });
    else {
      const pat = parseExpr();
      rules.push({ pat, body: isP("{") ? parseBlock() : null });
    }
  }
  return { begin, rules, end };
}

const cmdAwk: Cmd = (c) => {
  let FS = " ";
  const pre = new Map<string, AV>();
  const rest: string[] = [];
  for (let i = 0; i < c.args.length; i++) {
    const a = c.args[i];
    if (a === "-F") FS = c.args[++i] ?? " ";
    else if (a.startsWith("-F")) FS = a.slice(2);
    else if (a === "-v") {
      const kv = (c.args[++i] ?? "").split("=");
      pre.set(kv[0], kv.slice(1).join("="));
    } else rest.push(a);
  }
  if (FS === "\\t") FS = "\t";
  if (rest.length === 0) return fail("usage: awk [-F fs][-v var=value] 'prog' [file ...]", 2);
  let prog: ReturnType<typeof compileAwk>;
  try {
    prog = compileAwk(rest[0]);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "awk: 構文エラー", 2);
  }
  const r = inputs(c, rest.slice(1));
  const st: AwkState = { vars: pre, arrays: new Map(), fields: [], line: "", NR: 0, FS, out: [] };
  try {
    let exited = false;
    for (const b of prog.begin) if (b(st) === "exit") exited = true;
    if (!exited) {
      outer: for (const it of r.items) {
        for (const ln of splitLines(it.text)) {
          st.NR++;
          st.line = ln;
          st.fields = splitFields(ln, st.FS);
          for (const rule of prog.rules) {
            if (rule.pat && !truthy2(rule.pat(st))) continue;
            if (!rule.body) {
              st.out.push(st.line + "\n");
              continue;
            }
            let res: "next" | "exit" | void = undefined;
            for (const stmt of rule.body) {
              res = stmt(st);
              if (res) break;
            }
            if (res === "next") break;
            if (res === "exit") break outer;
          }
        }
      }
    }
    for (const e of prog.end) if (e(st) === "exit") break;
  } catch (e) {
    return fail(e instanceof Error ? e.message : "awk: 実行エラー", 2);
  }
  return { out: st.out.join(""), err: r.err, code: r.err ? 2 : 0 };
};
const truthy2 = (v: AV) => (typeof v === "number" ? v !== 0 : v !== "" && !(numLike(v) && parseFloat(v) === 0));

/* ---------------- cut / sort / uniq ---------------- */

function parseRanges(spec: string): ((i: number, n: number) => boolean) | null {
  const parts = spec.split(",");
  const rs: [number, number][] = [];
  for (const p of parts) {
    const m = /^(\d*)(-?)(\d*)$/.exec(p);
    if (!m || (m[1] === "" && m[3] === "")) return null;
    const a = m[1] === "" ? 1 : parseInt(m[1], 10);
    const b = m[2] === "" ? a : m[3] === "" ? Infinity : parseInt(m[3], 10);
    rs.push([a, b]);
  }
  return (i) => rs.some(([a, b]) => i >= a && i <= b);
}

const cmdCut: Cmd = (c) => {
  const o = parseOpts(c.args, ["d", "f", "c", "delimiter", "fields", "characters"]);
  const delim = o.vals.d ?? o.vals.delimiter ?? "\t";
  const fspec = o.vals.f ?? o.vals.fields;
  const cspec = o.vals.c ?? o.vals.characters;
  if (fspec === undefined && cspec === undefined) return fail("cut: you must specify a list of bytes, characters, or fields", 1);
  const sel = parseRanges((fspec ?? cspec) as string);
  if (!sel) return fail("cut: invalid field range", 1);
  const r = inputs(c, o.rest);
  const out: string[] = [];
  for (const it of r.items)
    for (const ln of splitLines(it.text)) {
      if (cspec !== undefined) out.push([...ln].filter((_ch, i) => sel(i + 1, 0)).join(""));
      else if (!ln.includes(delim)) {
        if (!o.flags.has("s")) out.push(ln);
      } else out.push(ln.split(delim).filter((_f, i) => sel(i + 1, 0)).join(delim));
    }
  return { out: joinLines(out), err: r.err, code: r.err ? 1 : 0 };
};

const cmdSort: Cmd = (c) => {
  const o = parseOpts(c.args, ["k", "t", "key", "field-separator"]);
  const rev = o.flags.has("r");
  const num = o.flags.has("n");
  const uniq = o.flags.has("u");
  const fold = o.flags.has("f");
  const sep = o.vals.t ?? o.vals["field-separator"];
  const kspec = o.vals.k ?? o.vals.key;
  let kFrom = 0;
  let kTo = Infinity;
  if (kspec) {
    const m = /^(\d+)(?:\.\d+)?(?:,(\d+))?/.exec(kspec);
    if (!m) return fail(`sort: invalid key: ${kspec}`, 2);
    kFrom = parseInt(m[1], 10) - 1;
    kTo = m[2] ? parseInt(m[2], 10) - 1 : Infinity;
  }
  const r = inputs(c, o.rest);
  const lines = r.items.flatMap((it) => splitLines(it.text));
  const keyOf = (ln: string) => {
    if (!kspec) return ln;
    const fs = sep ? ln.split(sep) : ln.split(/\s+/).filter(Boolean);
    return fs.slice(kFrom, kTo === Infinity ? undefined : kTo + 1).join(sep ?? " ");
  };
  const numOf = (s: string) => {
    const m = /^\s*[+-]?(\d+\.?\d*|\.\d+)/.exec(s);
    return m ? parseFloat(m[0]) : 0;
  };
  const cmp = (a: string, b: string): number => {
    let ka = keyOf(a);
    let kb = keyOf(b);
    let d: number;
    if (num) d = numOf(ka) - numOf(kb);
    else {
      if (fold) {
        ka = ka.toLowerCase();
        kb = kb.toLowerCase();
      }
      d = ka < kb ? -1 : ka > kb ? 1 : 0;
    }
    if (d === 0) d = a < b ? -1 : a > b ? 1 : 0;
    return rev ? -d : d;
  };
  let sorted = lines.slice().sort(cmp);
  if (uniq) sorted = sorted.filter((l, i) => i === 0 || (num ? numOf(keyOf(l)) !== numOf(keyOf(sorted[i - 1])) : keyOf(l) !== keyOf(sorted[i - 1])));
  return { out: joinLines(sorted), err: r.err, code: r.err ? 2 : 0 };
};

const cmdUniq: Cmd = (c) => {
  const o = parseOpts(c.args);
  const r = inputs(c, o.rest.slice(0, 1));
  const groups: { line: string; n: number }[] = [];
  const ci = o.flags.has("i");
  for (const it of r.items)
    for (const ln of splitLines(it.text)) {
      const last = groups[groups.length - 1];
      if (last && (ci ? last.line.toLowerCase() === ln.toLowerCase() : last.line === ln)) last.n++;
      else groups.push({ line: ln, n: 1 });
    }
  const sel = groups.filter((g) => (o.flags.has("d") ? g.n > 1 : o.flags.has("u") ? g.n === 1 : true));
  return { out: joinLines(sel.map((g) => (o.flags.has("c") ? `${String(g.n).padStart(7)} ${g.line}` : g.line))), err: r.err, code: r.err ? 1 : 0 };
};

/* ---------------- base64 / strings ---------------- */

function utf8ToBinary(s: string): string {
  let bin = "";
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return bin;
}

const cmdBase64: Cmd = (c) => {
  const o = parseOpts(c.args, ["w"]);
  const decode = o.flags.has("d") || o.flags.has("decode");
  const r = inputs(c, o.rest.slice(0, 1));
  if (r.err) return fail(r.err);
  const text = r.items[0]?.text ?? "";
  if (decode) {
    const clean = text.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) return { out: "", err: "base64: invalid input", code: 1 };
    try {
      const bin = atob(clean);
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      return ok(new TextDecoder("utf-8").decode(bytes));
    } catch {
      return { out: "", err: "base64: invalid input", code: 1 };
    }
  }
  const enc = btoa(utf8ToBinary(text));
  const w = o.vals.w !== undefined ? parseInt(o.vals.w, 10) : 76;
  if (!w) return ok(enc + "\n");
  const chunks: string[] = [];
  for (let i = 0; i < enc.length; i += w) chunks.push(enc.slice(i, i + w));
  return ok(joinLines(chunks));
};

const cmdStrings: Cmd = (c) => {
  const o = parseOpts(c.args, ["n"]);
  const min = o.vals.n ? parseInt(o.vals.n, 10) : 4;
  const r = inputs(c, o.rest);
  const out: string[] = [];
  for (const it of r.items) for (const m of it.text.matchAll(/[\x20-\x7e\t]+/g)) if (m[0].length >= min) out.push(m[0]);
  return { out: joinLines(out), err: r.err, code: r.err ? 1 : 0 };
};

/* ---------------- jq ---------------- */

type J = null | boolean | number | string | J[] | { [k: string]: J };
class JqError extends Error {}
type JFn = (v: J) => J[];

const jType = (v: J) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
const jTruthy = (v: J) => !(v === null || v === false);
function jCompare(a: J, b: J): number {
  const order = ["null", "boolean", "number", "string", "array", "object"];
  const ta = jType(a);
  const tb = jType(b);
  if (ta !== tb) return order.indexOf(ta) - order.indexOf(tb);
  if (ta === "number") return (a as number) - (b as number);
  if (ta === "string") return (a as string) < (b as string) ? -1 : (a as string) > (b as string) ? 1 : 0;
  if (ta === "boolean") return Number(a) - Number(b);
  if (ta === "array") {
    const x = a as J[];
    const y = b as J[];
    for (let i = 0; i < Math.min(x.length, y.length); i++) {
      const d = jCompare(x[i], y[i]);
      if (d) return d;
    }
    return x.length - y.length;
  }
  if (ta === "object") return JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0;
  return 0;
}
const jAdd = (a: J, b: J): J => {
  if (a === null) return b;
  if (b === null) return a;
  if (typeof a === "number" && typeof b === "number") return a + b;
  if (typeof a === "string" && typeof b === "string") return a + b;
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  if (jType(a) === "object" && jType(b) === "object") return { ...(a as object), ...(b as object) } as J;
  throw new JqError(`${jType(a)} (${JSON.stringify(a)}) and ${jType(b)} (${JSON.stringify(b)}) cannot be added`);
};

function jqCompile(src: string): JFn {
  type T = { t: "num" | "str" | "id" | "p" | "field" | "eof"; v: string };
  const toks: T[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '"') {
      let s = "";
      i++;
      while (i < src.length && src[i] !== '"') {
        if (src[i] === "\\" && i + 1 < src.length) {
          const d = src[i + 1];
          s += d === "n" ? "\n" : d === "t" ? "\t" : d;
          i += 2;
        } else s += src[i++];
      }
      if (i >= src.length) throw new JqError("syntax error: 文字列が閉じられていません");
      i++;
      toks.push({ t: "str", v: s });
    } else if (/[0-9]/.test(c)) {
      const m = /^\d+(\.\d+)?/.exec(src.slice(i))!;
      toks.push({ t: "num", v: m[0] });
      i += m[0].length;
    } else if (c === "." && /[A-Za-z_]/.test(src[i + 1] ?? "")) {
      const m = /^\.[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      toks.push({ t: "field", v: m[0].slice(1) });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      toks.push({ t: "id", v: m[0] });
      i += m[0].length;
    } else {
      const two = src.slice(i, i + 2);
      if (["==", "!=", "<=", ">=", ".."].includes(two)) {
        toks.push({ t: "p", v: two });
        i += 2;
      } else {
        toks.push({ t: "p", v: c });
        i++;
      }
    }
  }
  toks.push({ t: "eof", v: "" });
  let pos = 0;
  const peek = () => toks[pos];
  const isP = (v: string) => peek().t === "p" && peek().v === v;
  const expectP = (v: string) => {
    if (!isP(v)) throw new JqError(`syntax error: '${v}' が必要です`);
    pos++;
  };
  const flat = (f: JFn, vs: J[]) => vs.flatMap((v) => f(v));

  const parsePipe = (): JFn => {
    let l = parseComma();
    while (isP("|")) {
      pos++;
      const r = parseComma();
      const a = l;
      l = (v) => flat(r, a(v));
    }
    return l;
  };
  const parseComma = (): JFn => {
    let l = parseOr();
    while (isP(",")) {
      pos++;
      const r = parseOr();
      const a = l;
      l = (v) => [...a(v), ...r(v)];
    }
    return l;
  };
  const kw = (w: string) => peek().t === "id" && peek().v === w;
  const parseOr = (): JFn => {
    let l = parseAnd();
    while (kw("or")) {
      pos++;
      const r = parseAnd();
      const a = l;
      l = (v) => a(v).flatMap((x) => (jTruthy(x) ? [true] : r(v).map((y) => jTruthy(y))));
    }
    return l;
  };
  const parseAnd = (): JFn => {
    let l = parseCmp();
    while (kw("and")) {
      pos++;
      const r = parseCmp();
      const a = l;
      l = (v) => a(v).flatMap((x) => (!jTruthy(x) ? [false] : r(v).map((y) => jTruthy(y))));
    }
    return l;
  };
  const parseCmp = (): JFn => {
    const l = parseAdd();
    const t = peek();
    if (t.t === "p" && ["==", "!=", "<", "<=", ">", ">="].includes(t.v)) {
      pos++;
      const r = parseAdd();
      return (v) =>
        l(v).flatMap((x) =>
          r(v).map((y) => {
            const d = jCompare(x, y);
            return t.v === "==" ? d === 0 : t.v === "!=" ? d !== 0 : t.v === "<" ? d < 0 : t.v === "<=" ? d <= 0 : t.v === ">" ? d > 0 : d >= 0;
          }),
        );
    }
    return l;
  };
  const parseAdd = (): JFn => {
    let l = parseMul();
    while (isP("+") || isP("-")) {
      const op = toks[pos++].v;
      const r = parseMul();
      const a = l;
      l = (v) =>
        a(v).flatMap((x) =>
          r(v).map((y) => {
            if (op === "+") return jAdd(x, y);
            if (typeof x === "number" && typeof y === "number") return x - y;
            throw new JqError(`${jType(x)} and ${jType(y)} cannot be subtracted`);
          }),
        );
    }
    return l;
  };
  const parseMul = (): JFn => {
    let l = parsePostfix();
    while (isP("*") || isP("/") || isP("%")) {
      const op = toks[pos++].v;
      const r = parsePostfix();
      const a = l;
      l = (v) =>
        a(v).flatMap((x) =>
          r(v).map((y) => {
            if (typeof x !== "number" || typeof y !== "number") throw new JqError(`${jType(x)} and ${jType(y)} cannot be ${op === "*" ? "multiplied" : op === "/" ? "divided" : "mod-ed"}`);
            return op === "*" ? x * y : op === "/" ? x / y : x % y;
          }),
        );
    }
    return l;
  };
  const index = (v: J, k: J): J => {
    if (typeof k === "string") {
      if (v === null) return null;
      if (jType(v) !== "object") throw new JqError(`Cannot index ${jType(v)} with "${k}"`);
      const o = v as { [k: string]: J };
      return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null;
    }
    if (typeof k === "number") {
      if (v === null) return null;
      if (!Array.isArray(v)) throw new JqError(`Cannot index ${jType(v)} with number`);
      const idx = k < 0 ? v.length + k : k;
      return v[idx] ?? null;
    }
    throw new JqError("Cannot index with this key");
  };
  const parseSuffixes = (base: JFn): JFn => {
    let f = base;
    for (;;) {
      if (peek().t === "field") {
        const name = toks[pos++].v;
        const g = f;
        f = (v) => g(v).map((x) => index(x, name));
      } else if (isP(".") && toks[pos + 1]?.t === "str") {
        pos++;
        const name = toks[pos++].v;
        const g = f;
        f = (v) => g(v).map((x) => index(x, name));
      } else if (isP("[")) {
        pos++;
        const g = f;
        if (isP("]")) {
          pos++;
          f = (v) =>
            g(v).flatMap((x) => {
              if (Array.isArray(x)) return x;
              if (jType(x) === "object") return Object.values(x as object) as J[];
              throw new JqError(`Cannot iterate over ${jType(x)}${x === null ? "" : ` (${JSON.stringify(x)})`}`);
            });
        } else {
          const idx = parsePipe();
          expectP("]");
          f = (v) => g(v).flatMap((x) => idx(v).map((k) => index(x, k)));
        }
      } else if (isP("?")) {
        pos++;
        const g = f;
        f = (v) => {
          try {
            return g(v);
          } catch {
            return [];
          }
        };
      } else if (isP(".") && (toks[pos + 1]?.t === "p" && toks[pos + 1].v === "[")) {
        pos++;
      } else break;
    }
    return f;
  };
  const parsePostfix = (): JFn => parseSuffixes(parsePrimary());
  const parsePrimary = (): JFn => {
    const t = peek();
    if (t.t === "num") {
      pos++;
      const n = parseFloat(t.v);
      return () => [n];
    }
    if (t.t === "str") {
      pos++;
      return () => [t.v];
    }
    if (t.t === "field") return (v) => [v];
    if (isP("..")) {
      pos++;
      const rec = (v: J): J[] => [v, ...(Array.isArray(v) ? v.flatMap(rec) : jType(v) === "object" ? Object.values(v as object).flatMap((x) => rec(x as J)) : [])];
      return (v) => rec(v);
    }
    if (isP(".")) {
      pos++;
      return (v) => [v];
    }
    if (isP("-")) {
      pos++;
      const e = parsePostfix();
      return (v) =>
        e(v).map((x) => {
          if (typeof x !== "number") throw new JqError(`${jType(x)} cannot be negated`);
          return -x;
        });
    }
    if (isP("(")) {
      pos++;
      const e = parsePipe();
      expectP(")");
      return e;
    }
    if (isP("[")) {
      pos++;
      if (isP("]")) {
        pos++;
        return () => [[]];
      }
      const e = parsePipe();
      expectP("]");
      return (v) => [e(v)];
    }
    if (isP("{")) {
      pos++;
      const ents: { k: JFn; v: JFn }[] = [];
      while (!isP("}")) {
        const kt = peek();
        let kf: JFn;
        let vf: JFn | null = null;
        if (kt.t === "id" || kt.t === "str") {
          pos++;
          const key = kt.v;
          kf = () => [key];
          vf = (v) => [index(v, key)];
        } else if (isP("(")) {
          pos++;
          kf = parsePipe();
          expectP(")");
        } else throw new JqError("syntax error: オブジェクトのキーが不正です");
        if (isP(":")) {
          pos++;
          vf = parseOr();
        }
        if (!vf) throw new JqError("syntax error: 値が必要です");
        ents.push({ k: kf, v: vf });
        if (isP(",")) pos++;
      }
      expectP("}");
      return (v) => {
        let acc: { [k: string]: J }[] = [{}];
        for (const e of ents)
          acc = acc.flatMap((o) =>
            e.k(v).flatMap((k) =>
              e.v(v).map((x) => {
                if (typeof k !== "string") throw new JqError("Object keys must be strings");
                return { ...o, [k]: x };
              }),
            ),
          );
        return acc;
      };
    }
    if (t.t === "id") {
      pos++;
      const name = t.v;
      const args: JFn[] = [];
      if (isP("(")) {
        pos++;
        args.push(parsePipe());
        while (isP(";")) {
          pos++;
          args.push(parsePipe());
        }
        expectP(")");
      }
      return jqFunc(name, args);
    }
    throw new JqError(`syntax error: 解釈できない記号です（${t.v || "式の終わり"}）`);
  };
  const jqFunc = (name: string, a: JFn[]): JFn => {
    const arr = (v: J, fn: string): J[] => {
      if (!Array.isArray(v)) throw new JqError(`${jType(v)} (${JSON.stringify(v)}) cannot be ${fn}`);
      return v;
    };
    switch (name) {
      case "length":
        return (v) => [v === null ? 0 : typeof v === "string" ? [...v].length : Array.isArray(v) ? v.length : jType(v) === "object" ? Object.keys(v as object).length : typeof v === "number" ? Math.abs(v) : (() => { throw new JqError(`${jType(v)} has no length`); })()];
      case "keys":
        return (v) => [Array.isArray(v) ? v.map((_x, i) => i) : jType(v) === "object" ? Object.keys(v as object).sort() : (() => { throw new JqError(`${jType(v)} has no keys`); })()];
      case "add":
        return (v) => [arr(v, "iterated over").reduce<J>((s, x) => jAdd(s, x), null)];
      case "map":
        return (v) => [arr(v, "iterated over").flatMap((x) => a[0](x))];
      case "select":
        return (v) => a[0](v).filter(jTruthy).map(() => v);
      case "sort":
        return (v) => [arr(v, "sorted, as it is not an array").slice().sort(jCompare)];
      case "sort_by":
        return (v) => [arr(v, "sorted, as it is not an array").slice().sort((x, y) => jCompare(a[0](x)[0] ?? null, a[0](y)[0] ?? null))];
      case "unique":
        return (v) => [arr(v, "sorted, as it is not an array").slice().sort(jCompare).filter((x, i, s) => i === 0 || jCompare(x, s[i - 1]) !== 0)];
      case "reverse":
        return (v) => [typeof v === "string" ? [...v].reverse().join("") : arr(v, "reversed").slice().reverse()];
      case "first":
        return (v) => [arr(v, "iterated over")[0] ?? null];
      case "last":
        return (v) => [arr(v, "iterated over").slice(-1)[0] ?? null];
      case "min":
        return (v) => [arr(v, "iterated over").slice().sort(jCompare)[0] ?? null];
      case "max":
        return (v) => [arr(v, "iterated over").slice().sort(jCompare).slice(-1)[0] ?? null];
      case "not":
        return (v) => [!jTruthy(v)];
      case "empty":
        return () => [];
      case "type":
        return (v) => [jType(v)];
      case "tostring":
        return (v) => [typeof v === "string" ? v : JSON.stringify(v)];
      case "tonumber":
        return (v) => {
          const n = typeof v === "number" ? v : Number(v);
          if (typeof v !== "number" && (typeof v !== "string" || Number.isNaN(n))) throw new JqError(`Cannot parse '${String(v)}' as a number`);
          return [n];
        };
      case "join":
        return (v) => a[0](v).map((sep) => arr(v, "iterated over").map((x) => (x === null ? "" : typeof x === "string" ? x : JSON.stringify(x))).join(String(sep)));
      case "has":
        return (v) => a[0](v).map((k) => (Array.isArray(v) ? typeof k === "number" && k >= 0 && k < v.length : jType(v) === "object" && typeof k === "string" && Object.prototype.hasOwnProperty.call(v, k)));
      case "test":
        return (v) =>
          a[0](v).map((re) => {
            if (typeof v !== "string") throw new JqError(`${jType(v)} (${JSON.stringify(v)}) cannot be matched, as it is not a string`);
            return new RegExp(String(re)).test(v);
          });
      case "ascii_downcase":
        return (v) => [String(v).toLowerCase()];
      case "ascii_upcase":
        return (v) => [String(v).toUpperCase()];
      case "startswith":
        return (v) => a[0](v).map((s) => String(v).startsWith(String(s)));
      case "endswith":
        return (v) => a[0](v).map((s) => String(v).endsWith(String(s)));
      case "split":
        return (v) => a[0](v).map((s) => String(v).split(String(s)));
      case "values":
        return (v) => (v === null ? [] : [v]);
      case "null":
        return () => [null];
      case "true":
        return () => [true];
      case "false":
        return () => [false];
      case "to_entries":
        return (v) => [Object.entries(v as object).map(([key, value]) => ({ key, value: value as J }))];
      default:
        throw new JqError(`${name}/${a.length} is not defined`);
    }
  };
  const f = parsePipe();
  if (peek().t !== "eof") throw new JqError(`syntax error: 解釈できない記号です（${peek().v}）`);
  return f;
}

function jqPrint(v: J, compact: boolean, raw: boolean, indent = 0): string {
  if (raw && typeof v === "string") return v;
  if (compact || v === null || typeof v !== "object") return JSON.stringify(v);
  const pad = "  ".repeat(indent + 1);
  const end = "  ".repeat(indent);
  if (Array.isArray(v)) return v.length === 0 ? "[]" : "[\n" + v.map((x) => pad + jqPrint(x, false, false, indent + 1)).join(",\n") + "\n" + end + "]";
  const ks = Object.keys(v);
  return ks.length === 0 ? "{}" : "{\n" + ks.map((k) => `${pad}${JSON.stringify(k)}: ${jqPrint(v[k], false, false, indent + 1)}`).join(",\n") + "\n" + end + "}";
}

const cmdJq: Cmd = (c) => {
  const o = parseOpts(c.args);
  const raw = o.flags.has("r");
  const compact = o.flags.has("c");
  let filter = ".";
  let files = o.rest;
  if (files.length) {
    filter = files[0];
    files = files.slice(1);
  }
  let fn: JFn;
  try {
    fn = jqCompile(filter);
  } catch (e) {
    return fail(`jq: error: ${e instanceof Error ? e.message : "構文エラー"}\njq: 1 compile error`, 3);
  }
  const r = inputs(c, files.slice(0, 1));
  if (r.err) return fail(r.err.replace(/^jq: /, "jq: error: Could not open "), 2);
  const text = r.items[0]?.text ?? "";
  let data: J;
  try {
    data = JSON.parse(text) as J;
  } catch (e) {
    return fail(`jq: error (at ${r.items[0]?.name ?? "<stdin>"}:0): ${e instanceof Error ? "JSON として解析できません（" + e.message.slice(0, 60) + "）" : "parse error"}`, 2);
  }
  try {
    const outs = fn(data);
    return ok(joinLines(outs.map((x) => jqPrint(x, compact, raw))));
  } catch (e) {
    return fail(`jq: error (at ${r.items[0]?.name ?? "<stdin>"}:${splitLines(text).length}): ${e instanceof Error ? e.message : "実行エラー"}`, 5);
  }
};

/* ---------------- ss / netstat ---------------- */

interface Conn {
  proto: string;
  state: string;
  rq: string;
  sq: string;
  local: string;
  peer: string;
  proc: string;
}
function readConns(sh: Shell): Conn[] {
  const n = sh.fs.get("/proc/net/connections");
  if (!n) return [];
  return splitLines(n.content)
    .filter((l) => !l.startsWith("#"))
    .map((l) => {
      const f = l.trim().split(/\s+/);
      return { proto: f[0], state: f[1], rq: f[2], sq: f[3], local: f[4], peer: f[5], proc: f[6] ?? "-" };
    });
}
const procInfo = (p: string) => {
  const m = /^(\d+)\/(.+)$/.exec(p);
  return m ? { pid: m[1], prog: m[2] } : null;
};

function netTool(c: Ctx, isSs: boolean): Res {
  const o = parseOpts(c.args);
  const f = o.flags;
  const showAll = f.has("a");
  const listenOnly = f.has("l");
  const showProc = f.has("p");
  c.sh.read.add("/proc/net/connections");
  let rows = readConns(c.sh);
  if (listenOnly) rows = rows.filter((r) => r.state === "LISTEN");
  else if (!showAll) rows = rows.filter((r) => r.state !== "LISTEN");
  if (isSs) {
    const cols = rows.map((r) => {
      const pi = procInfo(r.proc);
      return [r.state, r.rq, r.sq, r.local, r.peer, showProc && pi ? `users:(("${pi.prog}",pid=${pi.pid},fd=3))` : ""];
    });
    const head = ["State", "Recv-Q", "Send-Q", "Local Address:Port", "Peer Address:Port", showProc ? "Process" : ""];
    const all = [head, ...cols];
    const w = head.map((_h, i) => Math.max(...all.map((r) => r[i].length)));
    return ok(joinLines(all.map((r) => r.map((x, i) => (i === r.length - 1 ? x : x.padEnd(w[i]))).join(" ").trimEnd())));
  }
  const title = listenOnly ? "Active Internet connections (only servers)" : showAll ? "Active Internet connections (servers and established)" : "Active Internet connections (w/o servers)";
  const cols = rows.map((r) => {
    const pi = procInfo(r.proc);
    return [r.proto, r.rq, r.sq, r.local, r.peer.replace("0.0.0.0:*", "0.0.0.0:*"), r.state.replace("ESTAB", "ESTABLISHED").replace("TIME-WAIT", "TIME_WAIT"), showProc ? (pi ? `${pi.pid}/${pi.prog}` : "-") : ""];
  });
  const head = ["Proto", "Recv-Q", "Send-Q", "Local Address", "Foreign Address", "State", showProc ? "PID/Program name" : ""];
  const all = [head, ...cols];
  const w = head.map((_h, i) => Math.max(...all.map((r) => r[i].length)));
  return ok(title + "\n" + joinLines(all.map((r) => r.map((x, i) => (i === r.length - 1 ? x : x.padEnd(w[i]))).join(" ").trimEnd())));
}

/* ---------------- その他 ---------------- */

const HELP = `使えるコマンド（読み取り専用の模擬シェルです。何を実行しても、サーバーは壊れません）

  ナビ・閲覧:  pwd  ls [-la]  cd  cat [-n]  head [-n N]  tail [-n N]  find [-name P] [-type f|d]  wc [-l]  file
  解析・加工:  grep [-i -n -v -E -c -r -o -l]  awk '{print $N}'  cut -d -f  sort [-r -n -u -k]  uniq [-c]
               base64 [-d]  jq  strings  ss / netstat [-tnp]
  補助:        whoami  hostname  id  date  uname  echo  history  clear  help

  使い方のコツ:
    ・パイプ |  でコマンドをつなげます     例) grep Failed /var/log/auth.log | awk '{print $11}' | sort | uniq -c | sort -nr
    ・クォート  '...'  "..."  と  *  ?  のグロブが使えます     例) cat /etc/cron.d/*
    ・2>/dev/null でエラーを捨てられます     例) find / -name "*.php" 2>/dev/null
    ・Tab で補完、↑↓ で履歴、Ctrl+L で画面クリア
    ・; && || バッククォート \$( ) とファイルへのリダイレクトは、この環境では使えません。`;

const BLOCKED = new Set(["rm", "mv", "cp", "chmod", "chown", "kill", "pkill", "touch", "mkdir", "tee", "vi", "vim", "nano", "sed", "tr", "curl", "wget", "nc", "ncat", "ssh", "scp", "sudo", "su", "bash", "sh", "python", "python3", "node", "php", "perl", "mysql", "dd", "tar", "gzip", "ps", "top", "systemctl", "service", "crontab", "iptables", "reboot", "shutdown"]);

const COMMANDS: Record<string, Cmd> = {
  pwd: (c) => ok(c.sh.cwd + "\n"),
  ls: cmdLs,
  cd: cmdCd,
  cat: cmdCat,
  head: (c) => headTail(c, false),
  tail: (c) => headTail(c, true),
  find: cmdFind,
  wc: cmdWc,
  file: cmdFile,
  grep: cmdGrep,
  egrep: (c) => cmdGrep({ ...c, args: ["-E", ...c.args] }),
  fgrep: (c) => cmdGrep({ ...c, args: ["-F", ...c.args] }),
  awk: cmdAwk,
  cut: cmdCut,
  sort: cmdSort,
  uniq: cmdUniq,
  base64: cmdBase64,
  jq: cmdJq,
  strings: cmdStrings,
  ss: (c) => netTool(c, true),
  netstat: (c) => netTool(c, false),
  whoami: () => ok("analyst\n"),
  hostname: () => ok(HOSTNAME + "\n"),
  id: () => ok("uid=1003(analyst) gid=1003(analyst) groups=1003(analyst)\n"),
  date: () => ok("Thu Dec 10 05:02:00 UTC 2026\n"),
  uname: (c) => ok(c.args.includes("-a") ? "Linux prod-app-01 5.15.0-107-generic #117-Ubuntu SMP Fri Apr 26 12:26:49 UTC 2024 x86_64 x86_64 x86_64 GNU/Linux\n" : "Linux\n"),
  echo: (c) => {
    const noNl = c.args[0] === "-n";
    const t = (noNl ? c.args.slice(1) : c.args).join(" ");
    return ok(noNl ? t : t + "\n");
  },
  history: (c) => ok(joinLines(c.sh.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`))),
  help: () => ok(HELP + "\n"),
  clear: () => ok(""),
};
export const COMMAND_NAMES = [...Object.keys(COMMANDS)].sort();

/* ---------------- 実行器 ---------------- */

interface Stage {
  words: string[];
  discardErr: boolean;
  mergeErr: boolean;
}

function buildStages(toks: Tok[], sh: Shell): Stage[] {
  const stages: Tok[][] = [[]];
  for (const t of toks) {
    if (t.pipe) stages.push([]);
    else stages[stages.length - 1].push(t);
  }
  return stages.map((st) => {
    if (st.length === 0) throw new ShellError("構文エラー: | の前後には、コマンドが必要です");
    const words: string[] = [];
    let discardErr = false;
    let mergeErr = false;
    for (let i = 0; i < st.length; i++) {
      const t = st[i];
      if (!t.quoted && /^(\d?>|&>|>>)/.test(t.v)) {
        const m = /^(\d?>>?|&>|>>)(.*)$/.exec(t.v)!;
        let target = m[2];
        if (target === "") target = st[++i]?.v ?? "";
        const stderrOnly = m[1].startsWith("2");
        if (target === "&1") mergeErr = true;
        else if (target === "/dev/null") {
          if (stderrOnly || m[1] === "&>") discardErr = true;
          if (!stderrOnly) {
            /* 標準出力を捨てる指定は、この環境では意味を持たないので無視する */
          }
        } else throw new ShellError(`この環境は読み取り専用です。ファイル「${target}」へのリダイレクトはできません（/dev/null への 2>/dev/null のみ使えます）`);
        continue;
      }
      if (!t.quoted && /[*?[]/.test(t.v) && i > 0) words.push(...expandGlob(sh, t.v));
      else words.push(t.v);
    }
    return { words, discardErr, mergeErr };
  });
}

export function runLine(sh: Shell, rawLine: string): ExecResult {
  const line = rawLine.trim();
  if (line === "") return { lines: [], clear: false, stages: 0 };
  sh.history.push(line);
  sh.cmdCount++;
  const lines: OutLine[] = [];
  let clear = false;
  let stagesN = 1;
  try {
    const toks = tokenize(line, sh);
    const stages = buildStages(toks, sh);
    stagesN = stages.length;
    let stdin: string | null = null;
    let lastOut = "";
    const errs: string[] = [];
    for (const st of stages) {
      const name = st.words[0];
      if (name === undefined) throw new ShellError("構文エラー: コマンドがありません");
      sh.used.add(name);
      let res: Res;
      if (name === "clear") {
        clear = true;
        res = ok("");
      } else if (COMMANDS[name]) {
        try {
          res = COMMANDS[name]({ sh, args: st.words.slice(1), stdin, name });
        } catch (e) {
          res = fail(`${name}: ${e instanceof Error ? e.message : "実行エラー"}`);
        }
      } else if (BLOCKED.has(name)) res = fail(`bash: ${name}: この調査用の模擬環境では実行できません（読み取り専用・外部通信なし。help で使えるコマンドを確認できます）`, 126);
      else res = fail(`bash: ${name}: command not found`, 127);
      if (res.err && !st.discardErr) {
        if (st.mergeErr) res = { out: res.out + res.err + "\n", code: res.code };
        else errs.push(res.err);
      }
      stdin = res.out;
      lastOut = res.out;
    }
    for (const e of errs) for (const l of e.split("\n")) lines.push({ kind: "err", text: l });
    let out = lastOut;
    if (out.length > MAX_OUT) out = out.slice(0, MAX_OUT) + "\n…（出力が大きすぎるため、途中で切りました）\n";
    for (const l of splitLines(out)) lines.push({ kind: "out", text: l });
  } catch (e) {
    lines.push({ kind: "err", text: e instanceof ShellError ? e.message : "bash: 実行エラー" });
  }
  sh.lastOutput = lines.map((l) => l.text).join("\n");
  return { lines, clear, stages: stagesN };
}

/* ---------------- Tab 補完 ---------------- */

export interface Completion {
  /** 置き換え開始位置（buffer 内） */
  start: number;
  candidates: string[];
}

export function complete(sh: Shell, buffer: string): Completion {
  // 最後の「単語」を取り出す
  const m = /[^\s|]*$/.exec(buffer)!;
  const word = m[0];
  const start = m.index;
  const before = buffer.slice(0, start).replace(/\s+$/, "");
  const isCmd = before === "" || before.endsWith("|");
  if (isCmd && !word.includes("/")) return { start, candidates: COMMAND_NAMES.filter((n) => n.startsWith(word)) };
  // パス補完
  const slash = word.lastIndexOf("/");
  const dirPart = slash >= 0 ? word.slice(0, slash + 1) : "";
  const base = slash >= 0 ? word.slice(slash + 1) : word;
  const dirAbs = resolvePath(sh, dirPart === "" ? "." : dirPart);
  const dn = sh.fs.get(dirAbs);
  if (!dn || dn.type !== "dir" || dn.restricted) return { start, candidates: [] };
  const cands = (sh.children.get(dirAbs) ?? [])
    .map((p) => ({ name: nameOf(p), node: sh.fs.get(p)! }))
    .filter((e) => e.name.startsWith(base) && (base.startsWith(".") || !e.name.startsWith(".") || base === ""))
    .filter((e) => base !== "" || !e.name.startsWith("."))
    .map((e) => dirPart + e.name + (e.node.type === "dir" ? "/" : ""));
  return { start, candidates: cands };
}

export function commonPrefix(a: string[]): string {
  if (a.length === 0) return "";
  let p = a[0];
  for (const s of a) while (!s.startsWith(p)) p = p.slice(0, -1);
  return p;
}

/* ---------------- ミッションの判定（調査で見つけた証跡の照合。認証ではなく、学習用の実績） ---------------- */

export type MissionId = "m1" | "m2" | "m3" | "m4" | "m5";
export interface Verdict {
  ok: boolean;
  /** 不正解・前提未達のときの案内 */
  message: string;
}

export function judgeAnswer(id: MissionId, input: string): Verdict {
  const t = input.trim();
  if (t === "") return { ok: false, message: "回答を入力してください。" };
  switch (id) {
    case "m1":
      return t === ANSWERS.attackerIp ? { ok: true, message: "" } : { ok: false, message: "その IP は、侵入に成功した攻撃元ではないようです。「成功（Accepted）」の証跡と、access.log での動きを突き合わせてみましょう。" };
    case "m2":
      return t === ANSWERS.backdoorPath ? { ok: true, message: "" } : { ok: false, message: "WebShell のフルパス（/ から始まる絶対パス）ではないようです。隠しファイルも含めて、uploads/ を調べ直してみましょう。" };
    case "m3": {
      const host = t.toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "");
      return host === ANSWERS.c2Domain || t.toLowerCase() === ANSWERS.c2Token ? { ok: true, message: "" } : { ok: false, message: "C2 のドメイン（またはトークン）が違います。Base64 をデコードした結果の URL をよく見てみましょう。" };
    }
    case "m4": {
      const n = t.replace(/[,\s件]/g, "");
      return n === String(ANSWERS.exfilTotal) || t.toUpperCase() === ANSWERS.exfilCriticalId ? { ok: true, message: "" } : { ok: false, message: "総レコード件数（全テーブルの合計）か、sensitivity が critical の target_id を提出してください。" };
    }
    default:
      return { ok: false, message: "" };
  }
}

/** Mission 5：ss / netstat の実行と .bash_history の閲覧（実際の調査）を前提に、選択を判定する */
export function judgeM5(sh: Shell, port: string, persist: string): Verdict {
  const didNet = sh.used.has("ss") || sh.used.has("netstat");
  const didHist = sh.read.has("/home/deploy/.bash_history");
  if (!didNet || !didHist) {
    const need = [!didNet ? "ss（または netstat）で外部への接続を調べる" : "", !didHist ? "/home/deploy/.bash_history を読む" : ""].filter(Boolean).join("、");
    return { ok: false, message: `まず、ターミナルで調査してください：${need}。` };
  }
  if (port !== ANSWERS.c2Port) return { ok: false, message: "ポートが違います。ss -tnp で、外部アドレスへの接続のうち、怪しいプロセス（bash）の接続先ポートを確認しましょう。" };
  if (persist !== ANSWERS.firstPersistence) return { ok: false, message: "ポートは正解です。ただし、最初に潰す永続化はそれではありません。「自動で再接続・再感染する仕組み」はどれか、.bash_history と cron の内容から考えましょう。" };
  return { ok: true, message: "" };
}

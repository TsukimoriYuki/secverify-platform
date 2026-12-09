#!/usr/bin/env node
// drafts/auto-gen の下書き（PR Audit / 教育モジュール）を検収するための読み取り専用チェッカー。
//
//   node scripts/verify-drafts.mjs
//
// - drafts/auto-gen/ 配下は読み取りのみ（書き込みは drafts/verify-report.md だけ）。
// - 書き込み中のファイル（更新直後・不完全な JSON）はクラッシュせず SKIP する。
// - 追加の依存なし（プロジェクトの typescript を構文チェックに使用）。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// 動作確認用: --auto-dir <path> で入力ディレクトリを差し替えられる（既定は drafts/auto-gen）
const argIdx = process.argv.indexOf("--auto-dir");
const AUTO_DIR = argIdx > 0 && process.argv[argIdx + 1] ? path.resolve(process.argv[argIdx + 1]) : path.join(ROOT, "drafts", "auto-gen");
const PR_DIR = path.join(AUTO_DIR, "pr-audit");
const EDU_DIR = path.join(AUTO_DIR, "education");
const REPORT_PATH = argIdx > 0 ? path.join(AUTO_DIR, "..", "verify-report.test.md") : path.join(ROOT, "drafts", "verify-report.md");
const PR_DATA_PATH = path.join(ROOT, "src", "data", "prAuditData.ts");
const FOUNDATION_DATA_PATH = path.join(ROOT, "src", "data", "foundationData.ts");

/** 更新直後のファイルは、書き込み中の可能性があるので読まない */
const SETTLE_MS = 3000;

/* ------------------------------ 共通ユーティリティ ------------------------------ */

function readTextSafe(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

/** { ok, value } | { skip: 理由 } */
function loadJson(file) {
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    return { skip: "読み取り不可" };
  }
  if (Date.now() - st.mtimeMs < SETTLE_MS) return { skip: "更新直後（書き込み中の可能性）" };
  const text = readTextSafe(file);
  if (text === null) return { skip: "読み取り不可" };
  if (text.trim() === "") return { skip: "空ファイル（書き込み中の可能性）" };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { skip: "不完全な JSON（書き込み中の可能性）" };
  }
}

function listJson(dir, re) {
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => re.test(f))
      .sort();
  } catch {
    return [];
  }
}

const isStr = (v) => typeof v === "string" && v.trim() !== "";
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isInt = (v) => Number.isInteger(v);
const CWE_RE = /^CWE-\d+$/;

class Issues {
  constructor() {
    this.items = [];
  }
  fail(msg) {
    this.items.push({ level: "FAIL", msg });
  }
  warn(msg) {
    this.items.push({ level: "WARN", msg });
  }
  get status() {
    if (this.items.some((i) => i.level === "FAIL")) return "FAIL";
    if (this.items.length > 0) return "WARN";
    return "PASS";
  }
}

function* walkStrings(v, p = "") {
  if (typeof v === "string") yield [p, v];
  else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) yield* walkStrings(v[i], `${p}[${i}]`);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) yield* walkStrings(x, p ? `${p}.${k}` : k);
}

/* ------------------------------ ヒューリスティック ------------------------------ */

// 架空統計っぽい表現（このプラットフォームは実データを持たない）
const FAKE_STAT_PATTERNS = [
  /正答率/,
  /見逃し率/,
  /参加者の/,
  /受講者の\s*\d/,
  /\d+(?:\.\d+)?\s*[%％]\s*の?\s*(?:受講者|学習者|エンジニア|開発者|ユーザー|参加者)/,
  /アンケート(?:調査|結果)?/,
  /調査(?:によると|では|結果)/,
  /統計(?:によると|では)/,
];

function scanFakeStats(obj, issues) {
  const seen = new Set();
  for (const [p, s] of walkStrings(obj)) {
    for (const re of FAKE_STAT_PATTERNS) {
      const m = s.match(re);
      if (m) {
        const key = `${p}:${m[0]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        issues.warn(`架空統計っぽい表現「${m[0]}」(${p})`);
      }
    }
  }
}

/** 選択肢の長さのばらつき。最長/最短が閾値以上、または正解が最長なら警告 */
function checkOptionLengths(lengths, correctIndex, issues, label, ratioLimit = 1.8) {
  if (lengths.length < 2 || lengths.some((n) => n === 0)) return;
  const max = Math.max(...lengths);
  const min = Math.min(...lengths);
  const ratio = max / min;
  const correctLen = lengths[correctIndex];
  if (ratio >= ratioLimit) {
    const hint = correctLen === max ? "（正解が最長で透けやすい）" : correctLen === min ? "（正解が最短で透けやすい）" : "";
    issues.warn(`${label}の文字数差が大きい: 最長/最短=${ratio.toFixed(2)}倍 [${lengths.join(", ")}]${hint}`);
  } else if (correctLen === max && lengths.filter((n) => n === max).length === 1 && ratio >= 1.4) {
    issues.warn(`${label}で正解だけが最長 (${lengths.join(", ")})`);
  }
}

function isNoiseLine(content) {
  const t = content.trim();
  if (t === "") return "空行";
  if (/^(\/\/|\/\*|\*\/?|\*|#)/.test(t)) return "コメント行";
  if (/^[)\]}>;,\s]+$/.test(t)) return "閉じ括弧のみの行";
  return null;
}

/* ------------------------------ 構文・未定義シンボル ------------------------------ */

const KNOWN_GLOBALS = new Set(
  `undefined NaN Infinity globalThis process console Buffer URL URLSearchParams fetch Request Response Headers FormData Blob File
   ReadableStream WritableStream TextEncoder TextDecoder AbortController AbortSignal crypto setTimeout clearTimeout setInterval clearInterval
   queueMicrotask structuredClone performance require module exports __dirname __filename
   Promise JSON Math Date Number String Boolean Array Object Set Map WeakMap WeakSet Symbol BigInt RegExp Error TypeError RangeError
   Uint8Array Uint16Array Uint32Array Int8Array Float32Array Float64Array ArrayBuffer DataView Reflect Proxy Intl
   encodeURIComponent decodeURIComponent encodeURI decodeURI parseInt parseFloat isNaN isFinite escape unescape atob btoa
   Record Partial Readonly Required Pick Omit Exclude Extract NonNullable ReturnType Awaited Parameters InstanceType ReadonlyArray
   window document localStorage sessionStorage navigator location React JSX
   arguments this super`
    .split(/\s+/)
    .filter(Boolean)
);

function tokensOf(text) {
  return new Set(text.match(/[A-Za-z_$][\w$]*/g) ?? []);
}

function parseSnippet(code) {
  const attempt = (src, kind) => {
    const sf = ts.createSourceFile("snippet.tsx", src, ts.ScriptTarget.Latest, true, kind);
    return { sf, diags: sf.parseDiagnostics ?? [] };
  };
  const wrapPre = "async function __snippet__() {\n";
  const tries = [
    { src: code, kind: ts.ScriptKind.TS, offset: 0 },
    { src: code, kind: ts.ScriptKind.TSX, offset: 0 },
    { src: `${wrapPre}${code}\n}`, kind: ts.ScriptKind.TS, offset: 1 },
    { src: `${wrapPre}${code}\n}`, kind: ts.ScriptKind.TSX, offset: 1 },
  ];
  let best = null;
  for (const t of tries) {
    const r = attempt(t.src, t.kind);
    if (r.diags.length === 0) return { ok: true, sf: r.sf };
    if (!best || r.diags.length < best.diags.length) best = { ...r, offset: t.offset };
  }
  const errs = best.diags.slice(0, 3).map((d) => {
    const { line } = best.sf.getLineAndCharacterOfPosition(d.start ?? 0);
    return `L${line + 1 - best.offset}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`;
  });
  return { ok: false, errs };
}

function collectUnresolved(sf, knownFromContext) {
  const declared = new Set();
  const used = new Map();

  const declareBinding = (name) => {
    if (!name) return;
    if (ts.isIdentifier(name)) declared.add(name.text);
    else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
      for (const el of name.elements) if (ts.isBindingElement(el)) declareBinding(el.name);
    }
  };

  const visit = (node) => {
    if (ts.isImportClause(node) && node.name) declared.add(node.name.text);
    else if (ts.isImportSpecifier(node)) declared.add(node.name.text);
    else if (ts.isNamespaceImport(node)) declared.add(node.name.text);
    else if (ts.isImportEqualsDeclaration(node)) declared.add(node.name.text);
    else if (ts.isVariableDeclaration(node)) declareBinding(node.name);
    else if (ts.isParameter(node)) declareBinding(node.name);
    else if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isEnumDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isModuleDeclaration(node)) {
      if (node.name && ts.isIdentifier(node.name)) declared.add(node.name.text);
    } else if (ts.isFunctionExpression(node) && node.name) declared.add(node.name.text);
    else if (ts.isTypeParameterDeclaration(node)) declared.add(node.name.text);
    else if (ts.isCatchClause(node) && node.variableDeclaration) declareBinding(node.variableDeclaration.name);

    if (ts.isIdentifier(node)) {
      const p = node.parent;
      const isName =
        (ts.isPropertyAccessExpression(p) && p.name === node) ||
        (ts.isQualifiedName(p) && p.right === node) ||
        (ts.isPropertyAssignment(p) && p.name === node) ||
        (ts.isPropertySignature(p) && p.name === node) ||
        (ts.isPropertyDeclaration(p) && p.name === node) ||
        (ts.isMethodDeclaration(p) && p.name === node) ||
        (ts.isMethodSignature(p) && p.name === node) ||
        (ts.isBindingElement(p) && p.propertyName === node) ||
        (ts.isEnumMember(p) && p.name === node) ||
        (ts.isJsxAttribute(p) && p.name === node) ||
        (ts.isLabeledStatement(p) && p.label === node) ||
        (ts.isBreakOrContinueStatement(p) && p.label === node) ||
        (ts.isImportSpecifier(p) && p.propertyName === node) ||
        (ts.isExportSpecifier(p)) ||
        (ts.isNamedTupleMember(p) && p.name === node) ||
        (ts.isTypePredicateNode(p) && p.parameterName === node);
      const isDeclName =
        (ts.isVariableDeclaration(p) && p.name === node) ||
        (ts.isParameter(p) && p.name === node) ||
        (ts.isFunctionDeclaration(p) && p.name === node) ||
        (ts.isClassDeclaration(p) && p.name === node) ||
        (ts.isBindingElement(p) && p.name === node) ||
        (ts.isTypeParameterDeclaration(p) && p.name === node) ||
        (ts.isImportClause(p) && p.name === node) ||
        (ts.isImportSpecifier(p) && p.name === node) ||
        (ts.isNamespaceImport(p) && p.name === node);
      if (!isName && !isDeclName && !(ts.isJsxOpeningElement(p) || ts.isJsxClosingElement(p) || ts.isJsxSelfClosingElement(p)) ) {
        used.set(node.text, (used.get(node.text) ?? 0) + 1);
      } else if (ts.isJsxOpeningElement(p) || ts.isJsxSelfClosingElement(p)) {
        // 大文字始まりの JSX コンポーネントだけ参照として扱う
        if (/^[A-Z]/.test(node.text)) used.set(node.text, (used.get(node.text) ?? 0) + 1);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  const unresolved = [];
  for (const name of used.keys()) {
    if (name === "__snippet__") continue;
    if (declared.has(name) || KNOWN_GLOBALS.has(name) || knownFromContext.has(name)) continue;
    unresolved.push(name);
  }
  return unresolved;
}

function checkSnippet(code, contextText, issues, label = "safeReplacementCode") {
  if (!isStr(code)) return;
  const r = parseSnippet(code);
  if (!r.ok) {
    issues.fail(`${label} の構文エラー: ${r.errs.join(" / ")}`);
    return;
  }
  const unresolved = collectUnresolved(r.sf, tokensOf(contextText));
  if (unresolved.length > 0) {
    const shown = unresolved.slice(0, 8).join(", ");
    issues.warn(`${label} に宣言が見当たらないシンボル: ${shown}${unresolved.length > 8 ? " …" : ""}（スニペット内・diff 内・組み込みのいずれにも無い）`);
  }
}

/* ------------------------------ 既存データの参照（重複検出用） ------------------------------ */

function existingPrIds() {
  const text = readTextSafe(PR_DATA_PATH) ?? "";
  return new Set([...text.matchAll(/\n {4}id: "(\d{3})"/g)].map((m) => m[1]));
}

function existingFoundation() {
  const text = readTextSafe(FOUNDATION_DATA_PATH) ?? "";
  return {
    ids: new Set([...text.matchAll(/\n {4}id: "(f\d+)"/g)].map((m) => m[1])),
    nos: new Set([...text.matchAll(/\n {4}no: (\d+),/g)].map((m) => Number(m[1]))),
  };
}

/* ------------------------------ PR Audit 検証 ------------------------------ */

const PR_STR_FIELDS = [
  "id", "auditNumber", "dateLabel", "prNumber", "prTitle", "author", "sourceBranch", "targetBranch", "filePath", "hunkHeader",
  "description", "cweCode", "cweShort", "cweTitle", "explanation", "safeReplacementCode", "cursorRuleTitle", "cursorRuleStack",
  "cursorRuleMarkdown", "shareText",
];
const PR_NUM_FIELDS = ["additions", "deletions", "vulnerableLineNumber", "points"];

function checkPrDraft(d, ctx) {
  const issues = new Issues();
  const meta = {};

  // ---- 1. スキーマ ----
  for (const k of PR_STR_FIELDS) if (!isStr(d[k])) issues.fail(`必須フィールド欠落/空: ${k}`);
  for (const k of PR_NUM_FIELDS) if (!isNum(d[k])) issues.fail(`数値フィールド欠落/不正: ${k}`);
  if (!Array.isArray(d.diffLines) || d.diffLines.length === 0) issues.fail("diffLines が無い/空");
  if (!Array.isArray(d.reasonOptions) || d.reasonOptions.length === 0) issues.fail("reasonOptions が無い/空");
  if (!Array.isArray(d.acceptedLines)) issues.warn("acceptedLines が無い（vulnerableLineNumber のみが正解扱いになる）");

  const id = String(d.id ?? "");
  if (isStr(d.id)) {
    if (!/^\d{3}$/.test(id)) issues.fail(`id の形式が不正: ${id}`);
    if (ctx.existing.has(id)) issues.fail(`src/data/prAuditData.ts に同じ ID が既にある: #${id}`);
    if ((ctx.idCount.get(id) ?? 0) > 1) issues.fail(`下書き内で ID が重複: #${id}`);
    if (isStr(d.auditNumber) && !d.auditNumber.endsWith(`#${id}`)) issues.warn(`auditNumber が ID と不一致: ${d.auditNumber}`);
    if (isStr(d.shareText) && !d.shareText.includes(`#${id}`)) issues.warn("shareText に #ID が含まれていない");
  }
  if (isStr(d.dateLabel) && !/^\d{4}-\d{2}-\d{2}$/.test(d.dateLabel)) issues.warn(`dateLabel の形式: ${d.dateLabel}`);
  if (isStr(d.prNumber) && !/^#\d+$/.test(d.prNumber)) issues.warn(`prNumber の形式: ${d.prNumber}`);
  if (isStr(d.cweCode) && !CWE_RE.test(d.cweCode)) issues.fail(`cweCode が CWE-数字 形式でない: ${d.cweCode}`);
  if (d.points !== undefined && isNum(d.points) && d.points <= 0) issues.warn(`points が 0 以下: ${d.points}`);
  meta.cwe = d.cweCode ?? "-";
  meta.title = d.prTitle ?? "-";

  // ---- reasonOptions ----
  const opts = Array.isArray(d.reasonOptions) ? d.reasonOptions : [];
  let correctIdx = -1;
  if (opts.length > 0) {
    if (opts.length !== 4) issues.warn(`選択肢が ${opts.length} 個（4択が基本）`);
    const optIds = new Set();
    opts.forEach((o, i) => {
      for (const k of ["id", "cwe", "label", "description"]) if (!isStr(o?.[k])) issues.fail(`reasonOptions[${i}].${k} が欠落/空`);
      if (typeof o?.isCorrect !== "boolean") issues.fail(`reasonOptions[${i}].isCorrect が boolean でない`);
      if (isStr(o?.cwe) && !CWE_RE.test(o.cwe)) issues.fail(`reasonOptions[${i}].cwe が CWE-数字 形式でない: ${o.cwe}`);
      if (isStr(o?.id)) {
        if (optIds.has(o.id)) issues.fail(`選択肢 ID が重複: ${o.id}`);
        optIds.add(o.id);
      }
      if (o?.isCorrect === false && !isStr(o.whyWrong)) issues.warn(`誤答 ${o?.id ?? i} に whyWrong が無い`);
    });
    const corrects = opts.map((o, i) => (o?.isCorrect === true ? i : -1)).filter((i) => i >= 0);
    if (corrects.length !== 1) issues.fail(`正解選択肢が ${corrects.length} 個（1個のみ許可）`);
    else correctIdx = corrects[0];
    if (correctIdx >= 0 && isStr(d.cweCode) && opts[correctIdx].cwe !== d.cweCode) {
      issues.warn(`正解選択肢の cwe (${opts[correctIdx].cwe}) が cweCode (${d.cweCode}) と不一致`);
    }
    // ノイズ: 選択肢の長さ
    const labelLens = opts.map((o) => String(o?.label ?? "").length);
    const fullLens = opts.map((o) => String(o?.label ?? "").length + String(o?.description ?? "").length);
    if (correctIdx >= 0) {
      checkOptionLengths(labelLens, correctIdx, issues, "選択肢ラベル");
      checkOptionLengths(fullLens, correctIdx, issues, "選択肢（ラベル+説明）");
    }
  }
  meta.correctIdx = correctIdx;

  // ---- 2. diff 整合性 ----
  const dl = Array.isArray(d.diffLines) ? d.diffLines : [];
  const n = dl.length;
  if (n > 0) {
    let seqOk = true;
    let badType = false;
    dl.forEach((l, i) => {
      if (l?.lineNumber !== i + 1) seqOk = false;
      if (!["add", "remove", "context"].includes(l?.type)) badType = true;
      if (typeof l?.content !== "string") issues.fail(`diffLines[${i}].content が文字列でない`);
    });
    if (!seqOk) issues.fail("diffLines の lineNumber が 1 からの連番になっていない");
    if (badType) issues.fail("diffLines に不正な type がある（add/remove/context 以外）");

    const add = dl.filter((l) => l?.type === "add").length;
    const rem = dl.filter((l) => l?.type === "remove").length;
    const ctxN = dl.filter((l) => l?.type === "context").length;
    if (isNum(d.additions) && d.additions !== add) issues.fail(`additions=${d.additions} だが add 行は ${add}`);
    if (isNum(d.deletions) && d.deletions !== rem) issues.fail(`deletions=${d.deletions} だが remove 行は ${rem}`);
    if (isStr(d.hunkHeader)) {
      const m = d.hunkHeader.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (!m) issues.fail(`hunkHeader の形式が不正: ${d.hunkHeader}`);
      else {
        const oldN = m[2] === undefined ? 1 : Number(m[2]);
        const newN = m[4] === undefined ? 1 : Number(m[4]);
        if (oldN !== ctxN + rem || newN !== ctxN + add) {
          issues.fail(`hunkHeader(-${oldN}/+${newN}) が実数(-${ctxN + rem}/+${ctxN + add})と不一致`);
        }
        if (Number(m[1]) === 0 && oldN !== 0) issues.fail("hunkHeader の旧開始行が 0 なのに旧行数が 0 でない");
      }
    }

    const marked = dl.filter((l) => l?.isVulnerable === true).map((l) => l.lineNumber);
    const vul = d.vulnerableLineNumber;
    const acc = Array.isArray(d.acceptedLines) ? d.acceptedLines : [];
    if (isNum(vul)) {
      if (!isInt(vul) || vul < 1 || vul > n) issues.fail(`vulnerableLineNumber(${vul}) が diff の範囲外 (1〜${n})`);
      else {
        if (!marked.includes(vul)) issues.fail(`vulnerableLineNumber(${vul}) の行に isVulnerable が付いていない`);
        if (dl[vul - 1]?.type === "context") issues.warn(`脆弱行 ${vul} が context 行（変更行ではない）`);
        const why = isNoiseLine(String(dl[vul - 1]?.content ?? ""));
        if (why) issues.warn(`脆弱行 ${vul} が${why}を指している`);
      }
    }
    if (marked.length === 0) issues.fail("isVulnerable が付いた行が無い");
    if (Array.isArray(d.acceptedLines)) {
      const bad = acc.filter((x) => !isInt(x) || x < 1 || x > n);
      if (bad.length) issues.fail(`acceptedLines が範囲外/非整数: [${bad.join(", ")}]（diff は 1〜${n}）`);
      if (new Set(acc).size !== acc.length) issues.warn("acceptedLines に重複がある");
      if (isNum(vul) && !acc.includes(vul)) issues.fail(`acceptedLines に vulnerableLineNumber(${vul}) が含まれていない`);
      const unmarkedInAccepted = marked.filter((x) => !acc.includes(x));
      if (unmarkedInAccepted.length) issues.warn(`isVulnerable 行 [${unmarkedInAccepted.join(", ")}] が acceptedLines に含まれていない`);

      // ---- 3. ノイズ ----
      if (acc.length >= 5) issues.warn(`acceptedLines が ${acc.length} 行と広い [${acc.join(", ")}]`);
      for (const x of acc) {
        if (!isInt(x) || x < 1 || x > n) continue;
        const l = dl[x - 1];
        const why = isNoiseLine(String(l?.content ?? ""));
        if (why) issues.warn(`acceptedLines の ${x} 行目が${why}: 「${String(l.content).trim().slice(0, 30)}」`);
        else if (l?.type === "remove") issues.warn(`acceptedLines の ${x} 行目が削除行`);
      }
    }

    // 解説の「N行目」が diff の範囲内か / accepted のいずれかを指すか
    if (isStr(d.explanation)) {
      const refs = [...d.explanation.matchAll(/(\d+)\s*行目/g)].map((m) => Number(m[1]));
      const out = [...new Set(refs.filter((x) => x < 1 || x > n))];
      if (out.length) issues.warn(`解説の行番号 [${out.join(", ")}] が diff の範囲外（1〜${n}）`);
      if (refs.length > 0 && acc.length > 0 && !refs.some((x) => acc.includes(x))) {
        issues.warn("解説が言及する行番号が acceptedLines のどれとも一致しない");
      }
    }
  }

  // ---- 3. 架空統計 ----
  scanFakeStats(d, issues);

  // ---- 4. safeReplacementCode ----
  const context = dl.map((l) => String(l?.content ?? "")).join("\n");
  checkSnippet(d.safeReplacementCode, context, issues);

  meta.issues = issues;
  return meta;
}

/* ------------------------------ 教育モジュール検証 ------------------------------ */

const EDU_STR = ["id", "stageId", "title", "standard", "importance"];
const DIGEST_STR = [
  "stageId", "labId", "cweCode", "cweName", "owaspRef", "ogTitle", "summary", "impactScope", "remediationRule",
  "cursorRuleTitle", "cursorRuleStack", "cursorRuleMarkdown",
];

function checkEduDraft(d, ctx) {
  const issues = new Issues();
  const meta = {};
  for (const k of EDU_STR) if (!isStr(d[k])) issues.fail(`必須フィールド欠落/空: ${k}`);
  for (const k of ["no", "phase", "minutes"]) if (!isNum(d[k])) issues.fail(`数値フィールド欠落/不正: ${k}`);
  if (isStr(d.id)) {
    if (ctx.existing.ids.has(d.id)) issues.fail(`foundationData に同じ ID が既にある: ${d.id}`);
    if ((ctx.idCount.get(d.id) ?? 0) > 1) issues.fail(`下書き内で ID が重複: ${d.id}`);
  }
  if (isNum(d.no)) {
    if (ctx.existing.nos.has(d.no)) issues.warn(`モジュール番号 ${d.no} が公開済み Phase 0 と重複`);
    if ((ctx.noCount.get(d.no) ?? 0) > 1) issues.fail(`下書き内でモジュール番号が重複: ${d.no}`);
    if (d.no < 1 || d.no > 30) issues.warn(`モジュール番号 ${d.no} がロードマップ範囲(1〜30)外`);
  }
  if (isNum(d.minutes) && (d.minutes < 3 || d.minutes > 30)) issues.warn(`minutes=${d.minutes} が想定(3〜30)外`);
  meta.title = d.title ?? "-";

  if (!Array.isArray(d.concept) || d.concept.length !== 3 || d.concept.some((x) => !isStr(x))) issues.fail("concept は 3 行の文字列配列である必要がある");

  // quiz
  const q = d.quiz;
  let correctIdx = -1;
  if (!q || typeof q !== "object") issues.fail("quiz が無い");
  else {
    if (!isStr(q.prompt)) issues.fail("quiz.prompt が欠落/空");
    const opts = Array.isArray(q.options) ? q.options : [];
    if (opts.length < 3 || opts.length > 4) issues.fail(`quiz.options が ${opts.length} 個（3〜4個）`);
    opts.forEach((o, i) => {
      if (!isStr(o?.text)) issues.fail(`quiz.options[${i}].text が欠落/空`);
      if (typeof o?.isCorrect !== "boolean") issues.fail(`quiz.options[${i}].isCorrect が boolean でない`);
      if (!isStr(o?.reason)) issues.fail(`quiz.options[${i}].reason が欠落/空`);
    });
    const corrects = opts.map((o, i) => (o?.isCorrect === true ? i : -1)).filter((i) => i >= 0);
    if (corrects.length !== 1) issues.fail(`quiz の正解が ${corrects.length} 個（1個のみ許可）`);
    else correctIdx = corrects[0];
    if (!Array.isArray(q.hints) || q.hints.length !== 3 || q.hints.some((h) => !isStr(h))) issues.fail("quiz.hints は 3 段階の文字列配列である必要がある");
    if (correctIdx >= 0) checkOptionLengths(opts.map((o) => String(o?.text ?? "").length), correctIdx, issues, "クイズ選択肢");
  }
  meta.correctIdx = correctIdx;

  // labGuide
  const g = d.labGuide;
  if (!g || typeof g !== "object") issues.fail("labGuide が無い");
  else {
    if (!Array.isArray(g.brief) || g.brief.length === 0 || g.brief.length > 3) issues.fail("labGuide.brief は 1〜3 行の配列");
    if (!Array.isArray(g.hints) || g.hints.length !== 3 || g.hints.some((h) => !isStr(h?.label) || !isStr(h?.body))) issues.fail("labGuide.hints は {label, body} の 3 件");
    if (!isStr(g.successCriteria)) issues.fail("labGuide.successCriteria が欠落/空");
    if (!Array.isArray(g.practiceSteps) || g.practiceSteps.length === 0) issues.fail("labGuide.practiceSteps が欠落/空");
    if (!isStr(g.ruleSlug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(g.ruleSlug)) issues.fail(`labGuide.ruleSlug が kebab-case でない: ${g.ruleSlug}`);
    if (!isStr(g.ruleGlobs)) issues.fail("labGuide.ruleGlobs が欠落/空");
  }

  // patchOptions
  const po = Array.isArray(d.patchOptions) ? d.patchOptions : [];
  if (po.length !== 3) issues.fail(`patchOptions が ${po.length} 個（A/B/C の 3 個）`);
  const poIds = po.map((p) => p?.id);
  if (po.length === 3 && ["A", "B", "C"].some((x) => !poIds.includes(x))) issues.fail(`patchOptions の id が A/B/C でない: ${poIds.join(",")}`);
  po.forEach((p, i) => {
    for (const k of ["title", "summary", "filePath", "reviewFeedback"]) if (!isStr(p?.[k])) issues.fail(`patchOptions[${i}].${k} が欠落/空`);
    if (typeof p?.isCorrect !== "boolean") issues.fail(`patchOptions[${i}].isCorrect が boolean でない`);
    if (!Array.isArray(p?.diffLines) || p.diffLines.length === 0) issues.fail(`patchOptions[${i}].diffLines が欠落/空`);
    else if (p.diffLines.some((l) => !["add", "remove", "context"].includes(l?.type) || typeof l?.content !== "string")) issues.fail(`patchOptions[${i}].diffLines に不正な行がある`);
  });
  const pc = po.map((p, i) => (p?.isCorrect === true ? i : -1)).filter((i) => i >= 0);
  if (po.length > 0 && pc.length !== 1) issues.fail(`patchOptions の正解が ${pc.length} 個（1個のみ許可）`);
  if (po.length >= 2 && pc.length === 1 && po.every((p) => Array.isArray(p?.diffLines))) {
    const counts = po.map((p) => p.diffLines.length);
    const comments = po.map((p) => p.diffLines.filter((l) => /^\s*(\/\/|\/\*|\*)/.test(String(l?.content ?? ""))).length);
    const maxC = Math.max(...counts);
    const minC = Math.min(...counts);
    if (minC > 0 && maxC / minC >= 1.8) issues.warn(`修正案の diff 行数の差が大きい [${counts.join(", ")}]${counts[pc[0]] === maxC ? "（正解が最長）" : ""}`);
    if (Math.max(...comments) - Math.min(...comments) >= 3 && comments[pc[0]] === Math.max(...comments)) {
      issues.warn(`正解の修正案だけコメント量が多い [${comments.join(", ")}]`);
    }
    // 4. 修正案コードの構文
    po.forEach((p, i) => {
      const code = p.diffLines.filter((l) => l?.type !== "remove").map((l) => String(l.content)).join("\n");
      checkSnippet(code, "", issues, `patchOptions[${i}] のコード`);
    });
  }

  // digestCarte
  const dc = d.digestCarte;
  if (!dc || typeof dc !== "object") issues.fail("digestCarte が無い");
  else {
    for (const k of DIGEST_STR) if (!isStr(dc[k])) issues.fail(`digestCarte.${k} が欠落/空`);
    if (isStr(dc.cweCode) && !CWE_RE.test(dc.cweCode)) issues.fail(`digestCarte.cweCode が CWE-数字 形式でない: ${dc.cweCode}`);
    if (isStr(dc.owaspRef) && !/^OWASP\b/i.test(dc.owaspRef)) issues.warn(`digestCarte.owaspRef が OWASP 表記でない: ${dc.owaspRef}`);
  }
  meta.cwe = dc?.cweCode ?? "-";

  scanFakeStats(d, issues);
  meta.issues = issues;
  return meta;
}

/* ------------------------------ 実行・出力 ------------------------------ */

function displayWidth(s) {
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    w += (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) ? 2 : 1;
  }
  return w;
}
function padEnd(s, width) {
  const w = displayWidth(s);
  return w >= width ? s : s + " ".repeat(width - w);
}
function clip(s, width) {
  let out = "";
  let w = 0;
  for (const ch of String(s)) {
    const cw = displayWidth(ch);
    if (w + cw > width - 1) return out + "…";
    out += ch;
    w += cw;
  }
  return out;
}

function main() {
  const rows = [];
  const skipped = [];
  const notes = [];

  // ---- PR Audit ----
  const prFiles = listJson(PR_DIR, /^pr-\d+\.json$/);
  const prLoaded = [];
  for (const f of prFiles) {
    const r = loadJson(path.join(PR_DIR, f));
    if (r.skip) skipped.push({ file: `pr-audit/${f}`, reason: r.skip });
    else if (!r.value || typeof r.value !== "object") skipped.push({ file: `pr-audit/${f}`, reason: "JSON がオブジェクトでない" });
    else prLoaded.push({ file: f, d: r.value });
  }
  const prIdCount = new Map();
  for (const { d } of prLoaded) prIdCount.set(String(d.id), (prIdCount.get(String(d.id)) ?? 0) + 1);
  const existing = existingPrIds();
  const answerPositions = [];
  for (const { file, d } of prLoaded) {
    let meta;
    try {
      meta = checkPrDraft(d, { existing, idCount: prIdCount });
    } catch (e) {
      const issues = new Issues();
      issues.fail(`チェック中に例外: ${e?.message ?? e}`);
      meta = { issues, cwe: d?.cweCode ?? "-", title: d?.prTitle ?? "-", correctIdx: -1 };
    }
    if (meta.correctIdx >= 0) answerPositions.push(meta.correctIdx);
    rows.push({ kind: "PR監査", key: `#${d.id ?? file}`, file, cwe: meta.cwe, title: meta.title, issues: meta.issues });
  }
  if (answerPositions.length >= 8) {
    const counts = [0, 1, 2, 3].map((i) => answerPositions.filter((x) => x === i).length);
    const top = Math.max(...counts);
    if (top / answerPositions.length > 0.4) {
      notes.push(`PR監査: 正解位置が偏っている（A〜D = ${counts.join(" / ")}、全${answerPositions.length}問）`);
    }
  }
  const idsSorted = prLoaded.map((x) => Number(x.d.id)).filter(Number.isFinite).sort((a, b) => a - b);
  for (let i = 1; i < idsSorted.length; i++) {
    if (idsSorted[i] - idsSorted[i - 1] > 1) notes.push(`PR監査: ID の欠番 #${idsSorted[i - 1] + 1}〜#${idsSorted[i] - 1}`);
  }

  // ---- 教育モジュール ----
  const eduFiles = listJson(EDU_DIR, /\.json$/);
  const eduLoaded = [];
  for (const f of eduFiles) {
    const r = loadJson(path.join(EDU_DIR, f));
    if (r.skip) skipped.push({ file: `education/${f}`, reason: r.skip });
    else if (!r.value || typeof r.value !== "object") skipped.push({ file: `education/${f}`, reason: "JSON がオブジェクトでない" });
    else eduLoaded.push({ file: f, d: r.value });
  }
  const eduIdCount = new Map();
  const eduNoCount = new Map();
  for (const { d } of eduLoaded) {
    eduIdCount.set(String(d.id), (eduIdCount.get(String(d.id)) ?? 0) + 1);
    eduNoCount.set(d.no, (eduNoCount.get(d.no) ?? 0) + 1);
  }
  const fExisting = existingFoundation();
  const eduPositions = [];
  for (const { file, d } of eduLoaded) {
    let meta;
    try {
      meta = checkEduDraft(d, { existing: fExisting, idCount: eduIdCount, noCount: eduNoCount });
    } catch (e) {
      const issues = new Issues();
      issues.fail(`チェック中に例外: ${e?.message ?? e}`);
      meta = { issues, cwe: "-", title: d?.title ?? "-", correctIdx: -1 };
    }
    if (meta.correctIdx >= 0) eduPositions.push(meta.correctIdx);
    rows.push({ kind: "教育", key: String(d.id ?? file), file, cwe: meta.cwe, title: meta.title, issues: meta.issues });
  }
  if (eduPositions.length >= 5) {
    const counts = [0, 1, 2, 3].map((i) => eduPositions.filter((x) => x === i).length);
    if (Math.max(...counts) / eduPositions.length > 0.5) notes.push(`教育: クイズの正解位置が偏っている（A〜D = ${counts.join(" / ")}）`);
  }

  // ---- 画面出力 ----
  const sorted = [...rows].sort((a, b) => (a.kind === b.kind ? b.key.localeCompare(a.key) : a.kind.localeCompare(b.kind, "ja")));
  const count = (s) => rows.filter((r) => r.issues.status === s).length;
  console.log("");
  console.log("drafts/auto-gen 検収チェック（読み取り専用）");
  console.log("=".repeat(96));
  console.log(
    padEnd("ID", 8) + padEnd("種別", 8) + padEnd("CWE", 10) + padEnd("判定", 6) + padEnd("F", 3) + padEnd("W", 3) + "題名 / 先頭の指摘"
  );
  console.log("-".repeat(96));
  for (const r of sorted) {
    const f = r.issues.items.filter((i) => i.level === "FAIL").length;
    const w = r.issues.items.filter((i) => i.level === "WARN").length;
    const first = r.issues.items[0];
    const tail = first ? `[${first.level}] ${first.msg}` : r.title;
    console.log(
      padEnd(r.key, 8) + padEnd(r.kind, 8) + padEnd(String(r.cwe), 10) + padEnd(r.issues.status, 6) + padEnd(String(f), 3) + padEnd(String(w), 3) + clip(tail, 54)
    );
  }
  console.log("-".repeat(96));
  console.log(
    `検査 ${rows.length} 件: PASS ${count("PASS")} / WARN ${count("WARN")} / FAIL ${count("FAIL")}` +
      (skipped.length ? ` / SKIP ${skipped.length}（書き込み中・不完全な JSON）` : "")
  );
  console.log(`  PR監査 ${prLoaded.length} 件（ファイル ${prFiles.length}）、教育モジュール ${eduLoaded.length} 件（ファイル ${eduFiles.length}）`);
  for (const n of notes) console.log(`  注意: ${n}`);
  for (const s of skipped) console.log(`  SKIP: ${s.file} — ${s.reason}`);

  // ---- レポート ----
  const lines = [];
  lines.push("# 下書き検収レポート", "");
  lines.push(`- 生成: ${new Date().toISOString()}（\`node scripts/verify-drafts.mjs\`、\`drafts/auto-gen/\` は読み取りのみ）`);
  lines.push(`- 検査 ${rows.length} 件: **PASS ${count("PASS")} / WARN ${count("WARN")} / FAIL ${count("FAIL")}**${skipped.length ? ` / SKIP ${skipped.length}` : ""}`);
  lines.push(`- PR監査 ${prLoaded.length} 件 / 教育モジュール ${eduLoaded.length} 件`, "");
  if (notes.length) {
    lines.push("## 全体の注意", "");
    for (const n of notes) lines.push(`- ${n}`);
    lines.push("");
  }
  lines.push("## 一覧", "", "| ID | 種別 | CWE | 判定 | FAIL | WARN | 題名 |", "| --- | --- | --- | --- | --- | --- | --- |");
  for (const r of sorted) {
    const f = r.issues.items.filter((i) => i.level === "FAIL").length;
    const w = r.issues.items.filter((i) => i.level === "WARN").length;
    lines.push(`| ${r.key} | ${r.kind} | ${r.cwe} | ${r.issues.status} | ${f} | ${w} | ${String(r.title).replace(/\|/g, "\\|")} |`);
  }
  lines.push("");
  const todo = sorted.filter((r) => r.issues.status !== "PASS");
  lines.push("## 要確認リスト（問題 ID 別）", "");
  if (todo.length === 0) lines.push("すべて PASS です。", "");
  for (const r of todo) {
    lines.push(`### ${r.key}（${r.kind} / ${r.cwe}）${r.issues.status}`, "", `${r.title}　\`${r.kind === "PR監査" ? "pr-audit" : "education"}/${r.file}\``, "");
    for (const lv of ["FAIL", "WARN"]) {
      for (const i of r.issues.items.filter((x) => x.level === lv)) lines.push(`- [ ] **${lv}** ${i.msg}`);
    }
    lines.push("");
  }
  if (skipped.length) {
    lines.push("## SKIP（次回の実行で再確認）", "");
    for (const s of skipped) lines.push(`- \`${s.file}\` — ${s.reason}`);
    lines.push("");
  }
  try {
    fs.writeFileSync(REPORT_PATH, lines.join("\n"), "utf8");
    console.log(`\nレポート: ${path.relative(ROOT, REPORT_PATH)}`);
  } catch (e) {
    console.log(`\nレポートを書き出せませんでした: ${e?.message ?? e}`);
  }
  process.exitCode = count("FAIL") > 0 ? 1 : 0;
}

main();

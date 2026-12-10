/**
 * インシデント調査（Case 01・02）の途中経過。正解済みの設問だけを、localStorage に保存する（誤答は保存しない）。
 * 保存値は、読み込み時に、ID の形式・プロトタイプ汚染キー・データ側の正解との一致を、すべて検査する。
 */
const KEY = "secverify_incident_progress_v1";
const ID_RE = /^[a-z0-9-]{1,40}$/;
const BAD = new Set(["__proto__", "constructor", "prototype"]);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const okKey = (k: string) => ID_RE.test(k) && !BAD.has(k);

export type SolvedMap = Record<string, string>;
/** ケース ID → （設問 ID → 選んだ選択肢 ID） */
export type IncidentProgress = Record<string, SolvedMap>;

export interface CaseShape {
  id: string;
  questions: { id: string; answer: string; options: { id: string }[] }[];
}

function readAll(): unknown {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

/** 保存値の検査。正解として保存されているものだけを通す（古い・壊れた・書き換えられた値は捨てる） */
export function parseSolved(raw: unknown, c: CaseShape): SolvedMap {
  const out: SolvedMap = {};
  if (!isObj(raw) || !isObj(raw.cases)) return out;
  if (!Object.prototype.hasOwnProperty.call(raw.cases, c.id)) return out;
  const entry = raw.cases[c.id];
  if (!isObj(entry) || !isObj(entry.solved)) return out;
  for (const q of c.questions) {
    if (!Object.prototype.hasOwnProperty.call(entry.solved, q.id)) continue;
    const v = entry.solved[q.id];
    if (typeof v === "string" && v === q.answer && q.options.some((o) => o.id === v)) out[q.id] = v;
  }
  return out;
}

export function loadSolved(c: CaseShape): SolvedMap {
  return parseSolved(readAll(), c);
}

function sanitizeAll(raw: unknown): Record<string, { solved: SolvedMap }> {
  const out: Record<string, { solved: SolvedMap }> = {};
  if (!isObj(raw) || !isObj(raw.cases)) return out;
  for (const k of Object.keys(raw.cases)) {
    if (!okKey(k)) continue;
    const e = raw.cases[k];
    if (!isObj(e) || !isObj(e.solved)) continue;
    const solved: SolvedMap = {};
    for (const q of Object.keys(e.solved)) {
      const v = e.solved[q];
      if (okKey(q) && typeof v === "string" && ID_RE.test(v)) solved[q] = v;
    }
    out[k] = { solved };
  }
  return out;
}

/** その case の途中経過を保存する。空のマップを渡すと、そのケースの保存を消す（「最初からやり直す」） */
export function saveSolved(caseId: string, solved: SolvedMap): void {
  if (!okKey(caseId)) return;
  try {
    const cases = sanitizeAll(readAll());
    if (Object.keys(solved).length === 0) delete cases[caseId];
    else cases[caseId] = { solved };
    window.localStorage.setItem(KEY, JSON.stringify({ cases }));
  } catch {
    /* 保存できない環境では、画面内の状態だけで続行 */
  }
}

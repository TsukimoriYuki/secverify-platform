/**
 * 学習進捗のバックアップ（JSON エクスポート）と復元（インポート）。
 *
 * 安全方針（インポートは「信用できない入力」）:
 *  - 入力サイズの上限（文字数）・JSON パース・封筒（format / version）の検査
 *  - 保存キーは、許可リスト（このファイルの SCHEMAS）にあるものだけ。未知のキーは、ファイル全体を拒否
 *  - どの深さにも、__proto__ / constructor / prototype のキーがあれば、ファイル全体を拒否（無害化ではなく拒否）
 *  - 値は、JSON の基本型だけ。深さ・ノード数・文字列長・配列長に上限
 *  - 各キーごとに、型・範囲・ID 形式の厳格な検査。1 つでも不正なら、何も書き込まない
 *  - 書き込みは、全キーを検査し終えてから、まとめて行う。途中で失敗したら、元の値に戻す
 */

import { LESSON_VIDEO_IDS } from "@/data/lessonVideos";

export const BACKUP_FORMAT = "secverify-backup";
export const BACKUP_VERSION = 1;
/** インポートで受け付ける最大の文字数（約 2MB） */
export const MAX_IMPORT_CHARS = 2_000_000;

const MAX_DEPTH = 8;
const MAX_NODES = 60_000;
const MAX_STRING = 4_000;
const MAX_ARRAY = 2_000;
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const ID_RE = /^[a-z0-9-]{1,40}$/;
const REC_KEY_RE = /^[A-Za-z0-9._:-]{1,80}$/;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isDate = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && !Number.isNaN(new Date(v).getTime());
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

class BackupError extends Error {}
const bad = (msg: string): never => {
  throw new BackupError(msg);
};

/** 深さ・ノード数・文字列長・配列長・危険キーを検査する（超過・危険キーはすべて拒否） */
function scan(v: unknown, depth: number, budget: { n: number }, path: string): void {
  if (++budget.n > MAX_NODES) bad("データが大きすぎます（要素数の上限を超えています）。");
  if (v === null || typeof v === "boolean") return;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) bad(`${path} に不正な数値があります。`);
    return;
  }
  if (typeof v === "string") {
    if (v.length > MAX_STRING) bad(`${path} の文字列が長すぎます。`);
    return;
  }
  if (depth >= MAX_DEPTH) bad("データの入れ子が深すぎます。");
  if (Array.isArray(v)) {
    if (v.length > MAX_ARRAY) bad(`${path} の配列が長すぎます。`);
    v.forEach((x, i) => scan(x, depth + 1, budget, `${path}[${i}]`));
    return;
  }
  if (isObj(v)) {
    for (const k of Object.keys(v)) {
      if (BAD_KEYS.has(k)) bad(`危険なキー「${k}」が含まれているため、復元を中止しました（改ざんの疑い）。`);
      scan(v[k], depth + 1, budget, `${path}.${k}`);
    }
    return;
  }
  bad(`${path} に、JSON で表せない値があります。`);
}

/* ---------------- キーごとの厳格なスキーマ ---------------- */

type Validator = (v: unknown) => void;

function recordOf(v: unknown, what: string, each: (key: string, val: unknown) => void, keyRe: RegExp = REC_KEY_RE): void {
  if (!isObj(v)) bad(`${what} の形式が正しくありません。`);
  for (const k of Object.keys(v as Obj)) {
    if (!keyRe.test(k)) bad(`${what} に、不正なキー「${k.slice(0, 20)}」があります。`);
    each(k, (v as Obj)[k]);
  }
}

const labGroup = (v: unknown, what: string) =>
  recordOf(v, what, (_k, e) => {
    if (!isObj(e) || typeof e.passed !== "boolean" || !isDate(e.at) || !isInt(e.attempts, 0, 100000)) bad(`${what} の記録が不正です。`);
  });

const SCHEMAS: Record<string, Validator> = {
  /** 講座・PR 監査・ステージ・チャレンジ・アクティビティログ */
  secverify_platform_state_v3: (v) => {
    if (!isObj(v)) return bad("本体の進捗の形式が正しくありません。");
    const allowed = ["introDismissed", "foundationProgress", "studyProgress", "stageProgress", "prAudits", "challengeAnswers", "extraCweEntries", "extraCursorRules", "activityLog"];
    for (const k of Object.keys(v)) if (!allowed.includes(k)) bad(`本体の進捗に、未知の項目「${k.slice(0, 20)}」があります。`);
    if (hasOwn(v, "introDismissed") && typeof v.introDismissed !== "boolean") bad("introDismissed が不正です。");
    for (const k of ["foundationProgress", "studyProgress", "prAudits"]) {
      if (hasOwn(v, k)) recordOf(v[k], k, (_kk, e) => { if (!isObj(e)) bad(`${k} の記録が不正です。`); });
    }
    if (hasOwn(v, "stageProgress")) {
      recordOf(v.stageProgress, "stageProgress", (kk, e) => {
        if (!["0-1", "1-2", "2-1", "3-1"].includes(kk) || !isObj(e)) bad("stageProgress が不正です。");
      });
    }
    if (hasOwn(v, "challengeAnswers") && !isObj(v.challengeAnswers)) bad("challengeAnswers が不正です。");
    for (const [k, max] of [["extraCweEntries", 300], ["extraCursorRules", 300], ["activityLog", 700]] as const) {
      if (hasOwn(v, k)) {
        const a = v[k];
        if (!Array.isArray(a) || a.length > max || a.some((x) => !isObj(x))) bad(`${k} が不正です。`);
      }
    }
  },
  secverify_habit_v1: (v) => {
    if (!isObj(v)) return bad("継続記録の形式が正しくありません。");
    if (!isInt(v.streakDays, 0, 100000) || !isInt(v.xp, 0, 10_000_000)) bad("継続記録の数値が不正です。");
    for (const k of ["lastActiveDate", "dailyDate"]) {
      if (typeof v[k] !== "string" || !(v[k] === "" || /^\d{4}-\d{2}-\d{2}$/.test(v[k] as string))) bad(`${k} が不正です。`);
    }
    for (const k of ["completedStepIds", "unlockedStepIds", "graduatedQuizIds"]) {
      const a = v[k];
      if (!Array.isArray(a) || a.length > 400 || a.some((x) => typeof x !== "string" || !ID_RE.test(x))) bad(`${k} が不正です。`);
    }
    const q = v.revengeQueue;
    if (!Array.isArray(q) || q.length > 200 || q.some((x) => !isObj(x) || typeof x.quizId !== "string" || !ID_RE.test(x.quizId) || !isInt(x.correct, 0, 10))) bad("弱点キューが不正です。");
  },
  secverify_lab_v1: (v) => {
    if (!isObj(v)) return bad("実戦ラボの記録の形式が正しくありません。");
    for (const k of Object.keys(v)) if (!["patch", "burp", "incident"].includes(k)) bad("実戦ラボの記録に、未知の項目があります。");
    for (const k of ["patch", "burp", "incident"]) if (hasOwn(v, k)) labGroup(v[k], `実戦ラボ(${k})`);
  },
  secverify_events_v1: (v) => {
    if (!isObj(v) || !isObj(v.badges)) return bad("イベントバッジの形式が正しくありません。");
    recordOf(v.badges, "イベントバッジ", (_k, e) => {
      if (!isObj(e) || !isDate(e.at) || typeof e.badgeTitle !== "string" || !e.badgeTitle || e.badgeTitle.length > 80 || typeof e.roundLabel !== "string" || !e.roundLabel || e.roundLabel.length > 20) bad("イベントバッジの記録が不正です。");
    }, ID_RE);
  },
  secverify_incident_progress_v1: (v) => {
    if (!isObj(v) || !isObj(v.cases)) return bad("インシデント調査の途中経過の形式が正しくありません。");
    recordOf(v.cases, "インシデント調査", (_k, e) => {
      if (!isObj(e) || !isObj(e.solved)) bad("インシデント調査の記録が不正です。");
      recordOf((e as Obj).solved, "インシデント調査の回答", (_q, o) => {
        if (typeof o !== "string" || !ID_RE.test(o)) bad("インシデント調査の回答が不正です。");
      }, ID_RE);
    }, ID_RE);
  },
  secverify_capstone_v1: (v) => {
    if (!isObj(v) || typeof v.passed !== "boolean" || !isInt(v.score, 0, 1000) || !isInt(v.max, 1, 1000) || (v.score as number) > (v.max as number) || !isDate(v.at)) bad("Capstone の記録が不正です。");
  },
  secverify_level_check_v1: (v) => {
    if (!isObj(v) || !isInt(v.level, 1, 3) || !isInt(v.score, 0, 1000) || !isInt(v.recommendedNo, 0, 30)) return bad("レベル診断の記録が不正です。");
    if (hasOwn(v, "total") && !isInt(v.total, 0, 1000)) bad("レベル診断の記録が不正です。");
    if (hasOwn(v, "answeredAt") && typeof v.answeredAt !== "string") bad("レベル診断の日時が不正です。");
    if (hasOwn(v, "weak") && (!Array.isArray(v.weak) || v.weak.length > 50 || v.weak.some((x) => typeof x !== "string" || x.length > 60))) bad("レベル診断の弱点が不正です。");
  },
  secverify_recon_v1: (v) => {
    if (!isObj(v) || typeof v.reconMasterUnlocked !== "boolean" || !isObj(v.ctf)) return bad("隠し実績の形式が正しくありません。");
    for (const k of ["q1", "q2", "q3"]) if (typeof (v.ctf as Obj)[k] !== "boolean") bad("隠し実績が不正です。");
  },
  secverify_real_lab_v1: (v) => {
    if (!isObj(v) || !isObj(v.solved)) return bad("実機ラボの記録の形式が正しくありません。");
    for (const k of Object.keys(v.solved)) if (!["m1", "m2", "m3", "m4"].includes(k)) bad("実機ラボの記録に、未知の項目があります。");
    for (const k of ["m1", "m2", "m3", "m4"]) if (typeof (v.solved as Obj)[k] !== "boolean") bad("実機ラボの記録が不正です。");
  },
  secverify_sql_lab_v1: (v) => {
    if (!isObj(v) || !isObj(v.solved)) return bad("SQLite ラボの記録の形式が正しくありません。");
    const ids = ["m1", "m2", "m3", "m4", "m5"];
    for (const k of Object.keys(v.solved)) if (!ids.includes(k)) bad("SQLite ラボの記録に、未知の項目があります。");
    for (const k of ids) if (typeof (v.solved as Obj)[k] !== "boolean") bad("SQLite ラボの記録が不正です。");
  },
  secverify_cli_lab_v1: (v) => {
    if (!isObj(v) || !isObj(v.solved)) return bad("CLI ラボの記録の形式が正しくありません。");
    const ids = ["m1", "m2", "m3", "m4", "m5"];
    for (const k of Object.keys(v.solved)) if (!ids.includes(k)) bad("CLI ラボの記録に、未知の項目があります。");
    for (const k of ids) if (typeof (v.solved as Obj)[k] !== "boolean") bad("CLI ラボの記録が不正です。");
  },
  secverify_pcap_lab_v1: (v) => {
    if (!isObj(v) || !isObj(v.solved)) return bad("パケット解析ラボの記録の形式が正しくありません。");
    const ids = ["m1", "m2", "m3", "m4", "m5"];
    for (const k of Object.keys(v.solved)) if (!ids.includes(k)) bad("パケット解析ラボの記録に、未知の項目があります。");
    for (const k of ids) if (typeof (v.solved as Obj)[k] !== "boolean") bad("パケット解析ラボの記録が不正です。");
  },
  secverify_watched_videos_v1: (v) => {
    if (!isObj(v) || !isObj(v.watched)) return bad("視聴済み動画の記録の形式が正しくありません。");
    const ids = LESSON_VIDEO_IDS;
    for (const k of Object.keys(v.watched)) if (!ids.includes(k)) bad("視聴済み動画の記録に、未知の項目があります。");
    for (const k of Object.keys(v.watched)) if (!hasOwn(v.watched, k) || (v.watched as Obj)[k] !== true) bad("視聴済み動画の記録が不正です。");
  },
};

export const BACKUP_KEYS = Object.keys(SCHEMAS);

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: Record<string, Json>;
}

export interface BackupSummary {
  /** 講座の記録（基礎・講座モジュール・演習ステージの記録の件数） */
  courses: number;
  prAudits: number;
  burp: number;
  patch: number;
  incident: number;
  badges: number;
  secretBadges: number;
  /** 実機ラボのクリア数（0〜4） */
  realLab: number;
  /** SQLite Wasm ラボのクリア数（0〜5） */
  sqlLab: number;
  /** Linux CLI ラボのクリア数（0〜5） */
  cliLab: number;
  /** パケット解析ラボのクリア数（0〜5） */
  pcapLab: number;
  questSteps: number;
  streakDays: number;
  keys: number;
}

/** 検証済みデータから、人に見せる件数を数える */
export function summarize(data: Record<string, unknown>): BackupSummary {
  const count = (v: unknown) => (isObj(v) ? Object.keys(v).length : 0);
  const platform = isObj(data.secverify_platform_state_v3) ? data.secverify_platform_state_v3 : {};
  const lab = isObj(data.secverify_lab_v1) ? data.secverify_lab_v1 : {};
  const passed = (g: unknown) => (isObj(g) ? Object.values(g).filter((e) => isObj(e) && e.passed === true).length : 0);
  const stage = isObj(platform.stageProgress) ? Object.values(platform.stageProgress).filter((e) => isObj(e) && e.patched === true).length : 0;
  const events = isObj(data.secverify_events_v1) ? data.secverify_events_v1 : {};
  const recon = isObj(data.secverify_recon_v1) ? data.secverify_recon_v1 : {};
  const ctf = isObj(recon.ctf) ? recon.ctf : {};
  const habit = isObj(data.secverify_habit_v1) ? data.secverify_habit_v1 : {};
  const incident = isObj(data.secverify_incident_progress_v1) && isObj(data.secverify_incident_progress_v1.cases) ? data.secverify_incident_progress_v1.cases : {};
  return {
    courses: count(platform.foundationProgress) + count(platform.studyProgress) + stage,
    prAudits: count(platform.prAudits),
    burp: passed(lab.burp),
    patch: passed(lab.patch),
    incident: passed(lab.incident) + count(incident),
    badges: count(events.badges),
    secretBadges: (recon.reconMasterUnlocked === true ? 1 : 0) + (ctf.q1 === true && ctf.q2 === true && ctf.q3 === true ? 1 : 0),
    realLab: isObj(data.secverify_real_lab_v1) && isObj(data.secverify_real_lab_v1.solved) ? Object.values(data.secverify_real_lab_v1.solved).filter((x) => x === true).length : 0,
    sqlLab: isObj(data.secverify_sql_lab_v1) && isObj(data.secverify_sql_lab_v1.solved) ? Object.values(data.secverify_sql_lab_v1.solved).filter((x) => x === true).length : 0,
    cliLab: isObj(data.secverify_cli_lab_v1) && isObj(data.secverify_cli_lab_v1.solved) ? Object.values(data.secverify_cli_lab_v1.solved).filter((x) => x === true).length : 0,
    pcapLab: isObj(data.secverify_pcap_lab_v1) && isObj(data.secverify_pcap_lab_v1.solved) ? Object.values(data.secverify_pcap_lab_v1.solved).filter((x) => x === true).length : 0,
    questSteps: Array.isArray(habit.completedStepIds) ? habit.completedStepIds.length : 0,
    streakDays: typeof habit.streakDays === "number" ? habit.streakDays : 0,
    keys: Object.keys(data).length,
  };
}

/* ---------------- エクスポート ---------------- */

function localDateStamp(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 現在の進捗を、検証を通ったものだけ、封筒に入れて返す（壊れたキーは、書き出さない） */
export function buildBackup(now: Date = new Date()): { file: BackupFile; filename: string; skipped: string[] } {
  const data: Record<string, Json> = {};
  const skipped: string[] = [];
  for (const key of BACKUP_KEYS) {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      raw = null;
    }
    if (raw === null) continue;
    try {
      if (raw.length > MAX_IMPORT_CHARS) throw new BackupError("too large");
      const parsed: unknown = JSON.parse(raw);
      scan(parsed, 0, { n: 0 }, key);
      SCHEMAS[key](parsed);
      data[key] = parsed as Json;
    } catch {
      skipped.push(key);
    }
  }
  return {
    file: { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), data },
    filename: `secverify-backup-${localDateStamp(now)}.json`,
    skipped,
  };
}

/* ---------------- インポート（検証 → 件数プレビュー → 反映） ---------------- */

export type ParseResult =
  | { ok: true; data: Record<string, Json>; summary: BackupSummary; exportedAt: string }
  | { ok: false; error: string };

/** 貼り付け・ファイルの文字列を検証する。この関数は、何も書き込まない */
export function parseBackup(text: string): ParseResult {
  try {
    if (typeof text !== "string" || text.trim() === "") return { ok: false, error: "バックアップの内容が空です。" };
    if (text.length > MAX_IMPORT_CHARS) return { ok: false, error: "ファイルが大きすぎます（上限は約 2MB です）。" };
    let root: unknown;
    try {
      root = JSON.parse(text);
    } catch {
      return { ok: false, error: "JSON として読み取れませんでした。ファイルが壊れているか、別の形式です。" };
    }
    scan(root, 0, { n: 0 }, "backup");
    if (!isObj(root) || root.format !== BACKUP_FORMAT) return { ok: false, error: "SecVerify のバックアップファイルではありません（format が一致しません）。" };
    if (!isInt(root.version, 1, 1000)) return { ok: false, error: "バージョン情報が不正です。" };
    if ((root.version as number) > BACKUP_VERSION) return { ok: false, error: `新しい形式（v${root.version}）のバックアップです。アプリを更新してから、お試しください。` };
    if (!isDate(root.exportedAt)) return { ok: false, error: "出力日時が不正です。" };
    if (!isObj(root.data)) return { ok: false, error: "data の形式が正しくありません。" };
    const data = root.data;
    const keys = Object.keys(data);
    if (keys.length === 0) return { ok: false, error: "復元できる進捗が、含まれていません。" };
    for (const k of keys) {
      if (!hasOwn(SCHEMAS, k)) return { ok: false, error: `未対応のキー「${k.slice(0, 40)}」が含まれているため、復元を中止しました。` };
      SCHEMAS[k](data[k]);
    }
    return { ok: true, data: data as Record<string, Json>, summary: summarize(data), exportedAt: root.exportedAt as string };
  } catch (e) {
    if (e instanceof BackupError) return { ok: false, error: e.message };
    return { ok: false, error: "検証中に予期しないエラーが起きました。既存の進捗は、変更されていません。" };
  }
}

/** 現在の進捗の件数（上書きされる側のプレビュー用） */
export function currentSummary(): BackupSummary {
  const data: Record<string, unknown> = {};
  for (const key of BACKUP_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) data[key] = JSON.parse(raw);
    } catch {
      /* 壊れた値は、件数に含めない */
    }
  }
  return summarize(data);
}

/**
 * 検証済みのデータを、localStorage へ反映する。途中で失敗したら、書き込む前の値へ戻す。
 * ファイルに含まれるキーだけを上書きし、含まれないキーには触れない。
 */
export function applyBackup(data: Record<string, Json>): { ok: true; applied: number } | { ok: false; error: string } {
  const before = new Map<string, string | null>();
  try {
    for (const k of Object.keys(data)) {
      if (!hasOwn(SCHEMAS, k)) return { ok: false, error: "未対応のキーが含まれています。" };
      before.set(k, window.localStorage.getItem(k));
    }
    for (const k of Object.keys(data)) window.localStorage.setItem(k, JSON.stringify(data[k]));
    return { ok: true, applied: before.size };
  } catch {
    for (const [k, v] of before) {
      try {
        if (v === null) window.localStorage.removeItem(k);
        else window.localStorage.setItem(k, v);
      } catch {
        /* 戻せなかった場合も、続行する */
      }
    }
    return { ok: false, error: "保存に失敗しました（ブラウザの保存容量が足りない可能性があります）。元の進捗に戻しました。" };
  }
}

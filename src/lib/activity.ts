import {
  ActivityEvent,
  ChallengeAnswersState,
  CwePortfolioEntry,
  FoundationId,
  FoundationProgress,
  PlayableStageId,
  PrAuditState,
  StageProgress,
} from "@/types/platform";
import { PR_AUDIT_INDEX } from "@/data/prAuditIndex";

/* ------------------------------ スキルカテゴリ ------------------------------ */

export type SkillCategoryId = "authz" | "injection" | "network" | "frontend" | "secrets" | "logic";

export const SKILL_CATEGORIES: { id: SkillCategoryId; label: string; short: string }[] = [
  { id: "authz", label: "認証・認可", short: "認証認可" },
  { id: "injection", label: "インジェクション", short: "注入" },
  { id: "network", label: "SSRF・ネットワーク", short: "NW" },
  { id: "frontend", label: "Next.js・フロントエンド", short: "FE" },
  { id: "secrets", label: "秘密情報・暗号", short: "暗号" },
  { id: "logic", label: "競合・ロジック", short: "ロジック" },
];

const CWE_TO_CATEGORY: Record<string, SkillCategoryId> = {};
function assign(cat: SkillCategoryId, nums: number[]) {
  for (const n of nums) CWE_TO_CATEGORY[`CWE-${n}`] = cat;
}
assign("authz", [639, 862, 863, 285, 287, 306, 347, 345, 384, 613, 269, 284, 294, 732, 204]);
assign("injection", [89, 78, 22, 94, 77, 74, 1321, 915, 1333, 643, 91, 611, 502, 59, 434, 1336, 943, 1236, 113, 95]);
assign("network", [918, 942, 319, 601, 614, 444, 346, 523, 1385]);
assign("frontend", [79, 352, 472, 1021, 1004, 1275, 80, 116]);
assign("secrets", [798, 321, 327, 338, 916, 208, 259, 312, 311, 330, 329, 540, 532, 524, 209]);
assign("logic", [367, 362, 840, 770, 400, 799, 307, 829]);

export function cweCategory(cwe: string): SkillCategoryId {
  const code = cwe.match(/CWE-\d+/)?.[0] ?? cwe;
  return CWE_TO_CATEGORY[code] ?? "logic";
}

/** 演習ステージ・インシデント調査の所属カテゴリ（CWE が固定のもの） */
const STAGE_CATEGORY: Record<PlayableStageId, SkillCategoryId> = {
  "0-1": "frontend",
  "1-2": "secrets",
  "2-1": "authz",
  "3-1": "injection",
};

/* ------------------------------ 進捗スナップショット ------------------------------ */

export interface ProgressSnapshot {
  prAudits: Record<string, PrAuditState>;
  stageProgress: Record<PlayableStageId, StageProgress>;
  foundationProgress: Partial<Record<FoundationId, FoundationProgress>>;
  challengeAnswers: ChallengeAnswersState;
  extraCweEntries: CwePortfolioEntry[];
  activityLog: ActivityEvent[];
}

/* ------------------------------ 活動イベント ------------------------------ */

/** 有効な日時文字列か（NaN-NaN-NaN の元になる Invalid Date を弾く） */
export function isValidDateString(v: unknown): v is string {
  return typeof v === "string" && v.length > 0 && !Number.isNaN(new Date(v).getTime());
}

const ACTIVITY_KINDS = new Set(["pr-audit", "stage", "foundation", "incident", "study", "lab"]);

/** localStorage 由来の activityLog を検証し、壊れた要素・不正な日付を取り除く */
export function sanitizeActivityLog(raw: unknown): ActivityEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: ActivityEvent[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const e = v as Record<string, unknown>;
    if (typeof e.id !== "string" || !isValidDateString(e.at)) continue;
    if (typeof e.kind !== "string" || !ACTIVITY_KINDS.has(e.kind)) continue;
    if (typeof e.refId !== "string" || typeof e.title !== "string") continue;
    if (e.result !== "PASS" && e.result !== "MISSED") continue;
    out.push({
      id: e.id,
      at: e.at,
      kind: e.kind as ActivityEvent["kind"],
      refId: e.refId,
      cweCode: typeof e.cweCode === "string" ? e.cweCode : "",
      title: e.title,
      result: e.result,
      ...(e.review === true ? { review: true } : {}),
    });
  }
  return out;
}

function entryToEvent(e: CwePortfolioEntry): ActivityEvent | null {
  if (typeof e?.completedAt !== "string" || typeof e.id !== "string" || typeof e.exerciseTitle !== "string") return null;
  const m = e.completedAt.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
  if (!m) return null;
  const when = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  if (Number.isNaN(when.getTime())) return null;
  const at = when.toISOString();
  const review = e.exerciseTitle.includes("（復習）");
  const stage = e.id.match(/^cwe-live-stage-(.+)$/);
  if (stage) return { id: `legacy-${e.id}`, at, kind: "stage", refId: stage[1], cweCode: e.cweCode, title: e.exerciseTitle, result: "PASS" };
  const pr = e.id.match(/^cwe-live-pr-(\d+)$/);
  if (pr) return { id: `legacy-${e.id}`, at, kind: "pr-audit", refId: pr[1], cweCode: e.cweCode, title: e.exerciseTitle, result: "PASS", review };
  const fnd = e.id.match(/^cwe-live-foundation-(.+)$/);
  if (fnd) return { id: `legacy-${e.id}`, at, kind: "foundation", refId: fnd[1], cweCode: "Phase 0", title: e.exerciseTitle, result: "PASS", review };
  if (e.id.startsWith("cwe-live-inc-")) return { id: `legacy-${e.id}`, at, kind: "incident", refId: "all", cweCode: e.cweCode, title: e.exerciseTitle, result: "PASS" };
  return null;
}

/** 活動ログ + （ログ導入前の）カルテ記録から復元した合格イベント。新しい順。 */
export function collectEvents(s: ProgressSnapshot): ActivityEvent[] {
  const have = new Set(s.activityLog.filter((e) => e.result === "PASS").map((e) => `${e.kind}:${e.refId}`));
  const legacy: ActivityEvent[] = [];
  for (const entry of s.extraCweEntries) {
    const ev = entryToEvent(entry);
    if (!ev) continue;
    if (ev.kind === "incident") {
      if (s.activityLog.some((e) => e.kind === "incident")) continue;
    } else if (have.has(`${ev.kind}:${ev.refId}`)) continue;
    legacy.push(ev);
  }
  return [...s.activityLog, ...legacy].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/* ------------------------------ Streak（草） ------------------------------ */

export function dateKey(d: Date): string {
  if (Number.isNaN(d.getTime())) return "";
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export interface HeatCell {
  key: string;
  count: number;
  future: boolean;
}

export interface StreakSummary {
  /** 7 行（日〜土）× weeks 列。列ごとの配列 */
  weeks: HeatCell[][];
  monthLabels: { col: number; label: string }[];
  activeDays: number;
  current: number;
  longest: number;
  total: number;
}

export function buildStreak(events: ActivityEvent[], today: Date, weeks = 26): StreakSummary {
  const counts = new Map<string, number>();
  for (const e of events) {
    const k = dateKey(new Date(e.at));
    if (!k) continue;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfThisWeek = new Date(end);
  startOfThisWeek.setDate(end.getDate() - end.getDay());
  const start = new Date(startOfThisWeek);
  start.setDate(startOfThisWeek.getDate() - (weeks - 1) * 7);

  const cols: HeatCell[][] = [];
  const monthLabels: { col: number; label: string }[] = [];
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + w * 7 + d);
      const key = dateKey(day);
      col.push({ key, count: counts.get(key) ?? 0, future: day > end });
    }
    const firstOfCol = new Date(start);
    firstOfCol.setDate(start.getDate() + w * 7);
    if (firstOfCol.getMonth() !== lastMonth) {
      monthLabels.push({ col: w, label: `${firstOfCol.getMonth() + 1}月` });
      lastMonth = firstOfCol.getMonth();
    }
    cols.push(col);
  }

  // 連続日数（今日に記録が無ければ昨日までの連続を数える）
  const has = (d: Date) => counts.has(dateKey(d));
  const cursor = new Date(end);
  if (!has(cursor)) cursor.setDate(cursor.getDate() - 1);
  let current = 0;
  while (has(cursor)) {
    current++;
    cursor.setDate(cursor.getDate() - 1);
  }
  const sortedKeys = [...counts.keys()].sort();
  let longest = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const k of sortedKeys) {
    const [y, m, d] = k.split("-").map(Number);
    const cur = new Date(y, m - 1, d);
    if (prev && Math.round((cur.getTime() - prev.getTime()) / 86400000) === 1) run++;
    else run = 1;
    longest = Math.max(longest, run);
    prev = cur;
  }
  return { weeks: cols, monthLabels, activeDays: counts.size, current, longest, total: events.length };
}

/* ------------------------------ スキルマップ ------------------------------ */

export interface SkillRow {
  id: SkillCategoryId;
  label: string;
  short: string;
  total: number;
  done: number;
  attempts: number;
  passes: number;
  /** 習熟度 0〜1（解いた問題 / 公開中の問題） */
  mastery: number;
  /** 正答率 0〜1。試行が無ければ null */
  accuracy: number | null;
}

export function buildSkills(s: ProgressSnapshot, events: ActivityEvent[]): SkillRow[] {
  const rows = new Map<SkillCategoryId, SkillRow>();
  for (const c of SKILL_CATEGORIES) {
    rows.set(c.id, { ...c, total: 0, done: 0, attempts: 0, passes: 0, mastery: 0, accuracy: null });
  }
  const bump = (cat: SkillCategoryId, done: boolean) => {
    const r = rows.get(cat)!;
    r.total++;
    if (done) r.done++;
  };

  for (const c of PR_AUDIT_INDEX) bump(cweCategory(c.cweCode), Boolean(s.prAudits[c.id]?.passed));
  (Object.keys(STAGE_CATEGORY) as PlayableStageId[]).forEach((id) => bump(STAGE_CATEGORY[id], Boolean(s.stageProgress[id]?.patched)));
  const a = s.challengeAnswers;
  for (const solved of [a.q1Solved, a.q2Solved, a.q3Solved]) bump("network", solved);

  // 試行（初回の独立した提出のみ。解答閲覧後の復習は含めない）
  for (const e of events) {
    if (e.review) continue;
    let cat: SkillCategoryId | null = null;
    if (e.kind === "pr-audit") cat = cweCategory(e.cweCode);
    else if (e.kind === "stage") cat = STAGE_CATEGORY[e.refId as PlayableStageId] ?? null;
    if (!cat) continue;
    const r = rows.get(cat)!;
    r.attempts++;
    if (e.result === "PASS") r.passes++;
  }
  const net = rows.get("network")!;
  const incAttempts = a.q1Attempts + a.q2Attempts + a.q3Attempts;
  const incSolved = Number(a.q1Solved) + Number(a.q2Solved) + Number(a.q3Solved);
  if (incAttempts > 0) {
    net.attempts += Math.max(incAttempts, incSolved);
    net.passes += incSolved;
  }

  for (const r of rows.values()) {
    r.mastery = r.total === 0 ? 0 : r.done / r.total;
    r.accuracy = r.attempts === 0 ? null : Math.min(1, r.passes / r.attempts);
  }
  return SKILL_CATEGORIES.map((c) => rows.get(c.id)!);
}

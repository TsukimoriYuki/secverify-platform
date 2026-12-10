import { useSyncExternalStore } from "react";

/**
 * 継続エンジン。ハート制は採らず、ストリーク・今日の 3 分ゴール・弱点おさらい・一本道の解放だけを
 * localStorage に保存する。読み込みは型ガード付き（プロトタイプ汚染キーは捨てる）。
 * データ定義（gentlePathData）には依存しない：LP の初期バンドルに乗せないため。
 */

export interface RevengeItem {
  quizId: string;
  /** 復習での累計正解数（3 で卒業） */
  correct: number;
}

export interface HabitState {
  streakDays: number;
  /** 最後に 1 ステップ以上クリアした日（ローカル日付 YYYY-MM-DD） */
  lastActiveDate: string;
  /** 今日の 3 分ゴールを達成した日（ローカル日付） */
  dailyDate: string;
  xp: number;
  completedStepIds: string[];
  unlockedStepIds: string[];
  revengeQueue: RevengeItem[];
  graduatedQuizIds: string[];
}

export const REVENGE_MAX_SHOWN = 3;
export const REVENGE_GRADUATE_AT = 3;
export const XP_STEP = 20;
export const XP_QUIZ_FIRST_TRY = 5;
export const XP_REVENGE_BONUS = 15;

const KEY = "secverify_habit_v1";
const EMPTY: HabitState = {
  streakDays: 0,
  lastActiveDate: "",
  dailyDate: "",
  xp: 0,
  completedStepIds: [],
  unlockedStepIds: [],
  revengeQueue: [],
  graduatedQuizIds: [],
};

const ID_RE = /^[a-z0-9-]{1,40}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function ids(v: unknown, max = 200): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x === "string" && ID_RE.test(x) && !BAD_KEYS.has(x) && !out.includes(x)) out.push(x);
    if (out.length >= max) break;
  }
  return out;
}

const int = (v: unknown, min: number, max: number): number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : min;

const date = (v: unknown): string => (typeof v === "string" && DATE_RE.test(v) ? v : "");

export function parseHabit(raw: string | null): HabitState {
  if (!raw) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p)) return EMPTY;
    const queue: RevengeItem[] = [];
    if (Array.isArray(p.revengeQueue)) {
      for (const it of p.revengeQueue) {
        if (!isObj(it) || typeof it.quizId !== "string" || !ID_RE.test(it.quizId) || BAD_KEYS.has(it.quizId)) continue;
        if (queue.some((x) => x.quizId === it.quizId)) continue;
        queue.push({ quizId: it.quizId, correct: int(it.correct, 0, REVENGE_GRADUATE_AT - 1) });
        if (queue.length >= 100) break;
      }
    }
    return {
      streakDays: int(p.streakDays, 0, 100000),
      lastActiveDate: date(p.lastActiveDate),
      dailyDate: date(p.dailyDate),
      xp: int(p.xp, 0, 10000000),
      completedStepIds: ids(p.completedStepIds),
      unlockedStepIds: ids(p.unlockedStepIds),
      revengeQueue: queue,
      graduatedQuizIds: ids(p.graduatedQuizIds),
    };
  } catch {
    return EMPTY;
  }
}

/* ---------------- 日付 ---------------- */

export function localDate(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function yesterdayOf(today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  return localDate(new Date(y, m - 1, d - 1));
}

/** 表示用ストリーク：昨日か今日まで続いていなければ 0 */
export function displayStreak(s: HabitState, today: string = localDate()): number {
  if (s.lastActiveDate === today || s.lastActiveDate === yesterdayOf(today)) return s.streakDays;
  return 0;
}

export function isDailyDone(s: HabitState, today: string = localDate()): boolean {
  return s.dailyDate === today;
}

export function streakLabel(days: number): string {
  return days > 0 ? `🔥 ${days}日連続達成！` : "🔥 今日から始めよう";
}

/* ---------------- 外部ストア ---------------- */

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: HabitState = EMPTY;

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): HabitState {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseHabit(raw);
  return cachedValue;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function useHabit(): HabitState {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

function write(next: HabitState) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 保存できない環境では何もしない */
  }
  emit();
}

/* ---------------- 操作 ---------------- */

export interface CompleteResult {
  xpGained: number;
  streak: number;
  firstToday: boolean;
  alreadyDone: boolean;
}

/** ステップ完了。初回のみ XP・ストリークを加算する（同日 2 回目以降はストリークそのまま） */
export function completeStep(stepId: string, today: string = localDate()): CompleteResult {
  const cur = parseHabit(read());
  const already = cur.completedStepIds.includes(stepId);
  let streak = cur.streakDays;
  const firstToday = cur.lastActiveDate !== today;
  if (firstToday) streak = cur.lastActiveDate === yesterdayOf(today) ? cur.streakDays + 1 : 1;
  const xpGained = already ? 0 : XP_STEP;
  write({
    ...cur,
    streakDays: streak,
    lastActiveDate: today,
    dailyDate: today,
    xp: cur.xp + xpGained,
    completedStepIds: already ? cur.completedStepIds : [...cur.completedStepIds, stepId],
  });
  return { xpGained, streak, firstToday, alreadyDone: already };
}

export interface AnswerResult {
  xpGained: number;
  graduated: boolean;
  queued: boolean;
}

/**
 * クイズの回答を記録する。
 * - 不正解 → おさらいキューに登録（既にあれば据え置き）
 * - おさらいキュー内の問題に正解 → 累計 +1、+15 XP。3 回で卒業
 * - 初回で正解 → +5 XP
 */
export function recordQuizAnswer(quizId: string, correct: boolean, isFirstAttempt: boolean): AnswerResult {
  if (!ID_RE.test(quizId) || BAD_KEYS.has(quizId)) return { xpGained: 0, graduated: false, queued: false };
  const cur = parseHabit(read());
  const inQueue = cur.revengeQueue.find((x) => x.quizId === quizId);
  let queue = cur.revengeQueue;
  let graduated = cur.graduatedQuizIds;
  let xp = 0;
  let didGraduate = false;
  let queued = false;
  if (!correct) {
    if (!inQueue) {
      queue = [...queue, { quizId, correct: 0 }];
      graduated = graduated.filter((g) => g !== quizId);
      queued = true;
    }
  } else if (inQueue) {
    xp = XP_REVENGE_BONUS;
    const n = inQueue.correct + 1;
    if (n >= REVENGE_GRADUATE_AT) {
      queue = queue.filter((x) => x.quizId !== quizId);
      graduated = graduated.includes(quizId) ? graduated : [...graduated, quizId];
      didGraduate = true;
    } else {
      queue = queue.map((x) => (x.quizId === quizId ? { ...x, correct: n } : x));
    }
  } else if (isFirstAttempt) {
    xp = XP_QUIZ_FIRST_TRY;
  }
  write({ ...cur, revengeQueue: queue, graduatedQuizIds: graduated, xp: cur.xp + xp });
  return { xpGained: xp, graduated: didGraduate, queued };
}

/** 復習セッション完了（1 日 1 回のゴールとストリークにも数える） */
export function completeReview(today: string = localDate()): CompleteResult {
  const cur = parseHabit(read());
  let streak = cur.streakDays;
  const firstToday = cur.lastActiveDate !== today;
  if (firstToday) streak = cur.lastActiveDate === yesterdayOf(today) ? cur.streakDays + 1 : 1;
  write({ ...cur, streakDays: streak, lastActiveDate: today, dailyDate: today });
  return { xpGained: 0, streak, firstToday, alreadyDone: false };
}

/** 経験者スキップ／レベル診断の結果による一括解放 */
export function unlockSteps(stepIds: string[]): void {
  const cur = parseHabit(read());
  const merged = [...cur.unlockedStepIds];
  for (const id of ids(stepIds, 500)) if (!merged.includes(id)) merged.push(id);
  write({ ...cur, unlockedStepIds: merged.slice(0, 500) });
}

/** ノードが解放済みか。nodeIds は一本道の順序、lessonIds はその中のレッスン ID（ボスは含めない） */
export function isUnlocked(s: HabitState, nodeId: string, nodeIds: string[], lessonIds: Set<string>): boolean {
  if (s.unlockedStepIds.includes(nodeId)) return true;
  const idx = nodeIds.indexOf(nodeId);
  if (idx <= 0) return true;
  for (let i = idx - 1; i >= 0; i--) {
    if (lessonIds.has(nodeIds[i])) return s.completedStepIds.includes(nodeIds[i]);
  }
  return true;
}

export function resetHabit(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
  emit();
}

import { useSyncExternalStore } from "react";

/**
 * SQLite Wasm 実戦ラボ（/sql-lab）の進捗。localStorage に、型ガード付きで保存する。
 * 判定は端末の中だけで完結する（認証ではない）。固定の 5 キーだけを読み、それ以外は無視する。
 */
export type SqlLabId = "m1" | "m2" | "m3" | "m4" | "m5";
export interface SqlLabState {
  solved: Record<SqlLabId, boolean>;
}

/** ミッション本文・エンジンは /sql-lab でだけ読み込む。ここは、マイページ等から使う軽い部分だけ */
export const SQL_LAB_TOTAL = 5;
export const SQL_LAB_BADGE = "🗄️ Real SQLite Operator";
export const SQL_LAB_KEY = "secverify_sql_lab_v1";
const IDS: SqlLabId[] = ["m1", "m2", "m3", "m4", "m5"];
const EMPTY: SqlLabState = { solved: { m1: false, m2: false, m3: false, m4: false, m5: false } };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseSqlLab(raw: string | null): SqlLabState {
  if (!raw) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p) || !isObj(p.solved)) return EMPTY;
    const s = p.solved;
    const get = (k: SqlLabId) => Object.prototype.hasOwnProperty.call(s, k) && s[k] === true;
    return { solved: { m1: get("m1"), m2: get("m2"), m3: get("m3"), m4: get("m4"), m5: get("m5") } };
  } catch {
    return EMPTY;
  }
}

export function sqlLabCount(s: SqlLabState): number {
  return IDS.filter((id) => s.solved[id]).length;
}

/** スキルシート・マイページに出す行（未着手なら空。5/5 でバッジを追加）。5 軸のスコアには影響しない */
export function sqlLabLines(s: SqlLabState): string[] {
  const n = sqlLabCount(s);
  if (n === 0) return [];
  const out = [`🗄️ SQLite Wasm ラボ ${n}/${SQL_LAB_TOTAL} クリア`];
  if (n === SQL_LAB_TOTAL) out.push(SQL_LAB_BADGE);
  return out;
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: SqlLabState = EMPTY;

function read(): string | null {
  try {
    return window.localStorage.getItem(SQL_LAB_KEY);
  } catch {
    return null;
  }
}
function getSnapshot(): SqlLabState {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseSqlLab(raw);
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

export function useSqlLab(): SqlLabState {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

export function markSqlLabSolved(id: SqlLabId): void {
  const cur = parseSqlLab(read());
  const next: SqlLabState = { solved: { ...cur.solved, [id]: true } };
  try {
    window.localStorage.setItem(SQL_LAB_KEY, JSON.stringify(next));
  } catch {
    /* 保存できない環境では、画面内の表示だけ */
  }
  emit();
}

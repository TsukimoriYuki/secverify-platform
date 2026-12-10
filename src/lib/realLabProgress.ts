import { useSyncExternalStore } from "react";

/**
 * 実機ラボ（labs/docker-range）の進捗。localStorage に、型ガード付きで保存する。
 * 判定は端末の中だけで完結する（認証ではない）。固定の 4 キーだけを読み、それ以外は無視する。
 */
export type RealLabId = "m1" | "m2" | "m3" | "m4";
export interface RealLabState {
  solved: Record<RealLabId, boolean>;
}

/** ミッション本文（realLabData）は演習タブを開いたときだけ読み込む。ここは、マイページ等から使う軽い部分だけ */
export const REAL_LAB_TOTAL = 4;
export const REAL_LAB_BADGE = "🐳 Real Range Operator";
export const REAL_LAB_KEY = "secverify_real_lab_v1";
const IDS: RealLabId[] = ["m1", "m2", "m3", "m4"];
const EMPTY: RealLabState = { solved: { m1: false, m2: false, m3: false, m4: false } };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseRealLab(raw: string | null): RealLabState {
  if (!raw) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p) || !isObj(p.solved)) return EMPTY;
    const s = p.solved;
    const get = (k: RealLabId) => Object.prototype.hasOwnProperty.call(s, k) && s[k] === true;
    return { solved: { m1: get("m1"), m2: get("m2"), m3: get("m3"), m4: get("m4") } };
  } catch {
    return EMPTY;
  }
}

export function realLabCount(s: RealLabState): number {
  return IDS.filter((id) => s.solved[id]).length;
}

/** スキルシート・マイページに出す行（未着手なら空。4/4 でバッジを追加）。5 軸のスコアには影響しない */
export function realLabLines(s: RealLabState): string[] {
  const n = realLabCount(s);
  if (n === 0) return [];
  const out = [`🐳 実機ラボ ${n}/${REAL_LAB_TOTAL} クリア`];
  if (n === REAL_LAB_TOTAL) out.push(REAL_LAB_BADGE);
  return out;
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: RealLabState = EMPTY;

function read(): string | null {
  try {
    return window.localStorage.getItem(REAL_LAB_KEY);
  } catch {
    return null;
  }
}
function getSnapshot(): RealLabState {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseRealLab(raw);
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

export function useRealLab(): RealLabState {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

export function markRealLabSolved(id: RealLabId): void {
  const cur = parseRealLab(read());
  const next: RealLabState = { solved: { ...cur.solved, [id]: true } };
  try {
    window.localStorage.setItem(REAL_LAB_KEY, JSON.stringify(next));
  } catch {
    /* 保存できない環境では、画面内の表示だけ */
  }
  emit();
}

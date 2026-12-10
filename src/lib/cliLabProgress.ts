import { useSyncExternalStore } from "react";

/**
 * Linux CLI フォレンジック実験室（/cli-lab）の進捗。localStorage に、型ガード付きで保存する。
 * 判定は端末の中だけで完結する（認証ではない）。固定の 5 キーだけを読み、それ以外は無視する。
 */
export type CliLabId = "m1" | "m2" | "m3" | "m4" | "m5";
export interface CliLabState {
  solved: Record<CliLabId, boolean>;
}

/** ミッション本文・エンジンは /cli-lab でだけ読み込む。ここは、マイページ等から使う軽い部分だけ */
export const CLI_LAB_TOTAL = 5;
export const CLI_LAB_BADGE = "💻 Linux Forensics Operator";
export const CLI_LAB_KEY = "secverify_cli_lab_v1";
const IDS: CliLabId[] = ["m1", "m2", "m3", "m4", "m5"];
const EMPTY: CliLabState = { solved: { m1: false, m2: false, m3: false, m4: false, m5: false } };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseCliLab(raw: string | null): CliLabState {
  if (!raw) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p) || !isObj(p.solved)) return EMPTY;
    const s = p.solved;
    const get = (k: CliLabId) => Object.prototype.hasOwnProperty.call(s, k) && s[k] === true;
    return { solved: { m1: get("m1"), m2: get("m2"), m3: get("m3"), m4: get("m4"), m5: get("m5") } };
  } catch {
    return EMPTY;
  }
}

export function cliLabCount(s: CliLabState): number {
  return IDS.filter((id) => s.solved[id]).length;
}

/** スキルシート・マイページに出す行（未着手なら空。5/5 でバッジを追加）。5 軸のスコアには影響しない */
export function cliLabLines(s: CliLabState): string[] {
  const n = cliLabCount(s);
  if (n === 0) return [];
  const out = [`💻 Linux CLI 調査ラボ ${n}/${CLI_LAB_TOTAL} クリア`];
  if (n === CLI_LAB_TOTAL) out.push(CLI_LAB_BADGE);
  return out;
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: CliLabState = EMPTY;

function read(): string | null {
  try {
    return window.localStorage.getItem(CLI_LAB_KEY);
  } catch {
    return null;
  }
}
function getSnapshot(): CliLabState {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseCliLab(raw);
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

export function useCliLab(): CliLabState {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

export function markCliLabSolved(id: CliLabId): void {
  const cur = parseCliLab(read());
  const next: CliLabState = { solved: { ...cur.solved, [id]: true } };
  try {
    window.localStorage.setItem(CLI_LAB_KEY, JSON.stringify(next));
  } catch {
    /* 保存できない環境では、画面内の表示だけ */
  }
  emit();
}

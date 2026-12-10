import { useSyncExternalStore } from "react";

/** 卒業演習ハンズオン（No.30）の合格結果。localStorage に保存し、リロード・タブ切り替え後も保持する。 */
export interface CapstoneResult {
  passed: boolean;
  score: number;
  max: number;
  /** ISO 8601 */
  at: string;
}

const KEY = "secverify_capstone_v1";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: CapstoneResult | null = null;

export function parseCapstoneResult(raw: string | null): CapstoneResult | null {
  if (!raw) return null;
  try {
    const p: unknown = JSON.parse(raw);
    if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
    const r = p as Record<string, unknown>;
    const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1000 ? v : null);
    const score = int(r.score);
    const max = int(r.max);
    if (typeof r.passed !== "boolean" || score === null || max === null || max === 0 || score > max) return null;
    if (typeof r.at !== "string" || Number.isNaN(new Date(r.at).getTime())) return null;
    return { passed: r.passed, score, max, at: r.at };
  } catch {
    return null;
  }
}

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): CapstoneResult | null {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseCapstoneResult(raw);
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

export function useCapstoneResult(): CapstoneResult | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** 保存する。すでに合格済みなら、合格状態は維持する（高い得点のみ更新） */
export function saveCapstoneResult(next: CapstoneResult): void {
  const prev = parseCapstoneResult(read());
  const merged: CapstoneResult =
    prev?.passed && !next.passed
      ? prev
      : prev?.passed && next.passed && prev.score / prev.max >= next.score / next.max
      ? prev
      : next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    /* 保存できない環境（プライベートモード等）では、画面内の状態だけで続行 */
  }
  emit();
}

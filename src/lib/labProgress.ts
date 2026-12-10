import { useSyncExternalStore } from "react";
import { BURP_INDEX, PATCH_INDEX } from "@/data/labIndex";

/** 実戦ラボ（Patch Sandbox / Mini Burp）の合格記録。localStorage に型ガード付きで保存する。 */
export interface LabEntry {
  passed: boolean;
  /** ISO 8601 */
  at: string;
  attempts: number;
}

export interface LabProgress {
  patch: Record<string, LabEntry>;
  burp: Record<string, LabEntry>;
  /** インシデント調査（Case 01 / 02）。古い保存データには無いので、読み込み時に空で補う */
  incident: Record<string, LabEntry>;
}

/** 公開中の実戦ラボの数。データ本体ではなく軽量な索引の長さから求める（追加しても自動で追従する） */
export const PATCH_TOTAL = PATCH_INDEX.length;
export const BURP_TOTAL = BURP_INDEX.length;

export type LabKind = "patch" | "burp" | "incident";

const KEY = "secverify_lab_v1";
const EMPTY: LabProgress = { patch: {}, burp: {}, incident: {} };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: LabProgress = EMPTY;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function parseGroup(raw: unknown): Record<string, LabEntry> {
  const out: Record<string, LabEntry> = {};
  if (!isObj(raw)) return out;
  for (const k of Object.keys(raw)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    const e = raw[k];
    if (!isObj(e) || typeof e.passed !== "boolean") continue;
    if (typeof e.at !== "string" || Number.isNaN(new Date(e.at).getTime())) continue;
    const attempts = typeof e.attempts === "number" && Number.isInteger(e.attempts) && e.attempts >= 0 && e.attempts <= 100000 ? e.attempts : 0;
    out[k] = { passed: e.passed, at: e.at, attempts };
  }
  return out;
}

export function parseLabProgress(raw: string | null): LabProgress {
  if (!raw) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p)) return EMPTY;
    return { patch: parseGroup(p.patch), burp: parseGroup(p.burp), incident: parseGroup(p.incident) };
  } catch {
    return EMPTY;
  }
}

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): LabProgress {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseLabProgress(raw);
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

export function useLabProgress(): LabProgress {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

/** 試行を記録する。合格済みの状態は後から失敗しても維持する。戻り値は「今回が初めての合格か」 */
export function recordLabAttempt(kind: LabKind, id: string, passed: boolean): boolean {
  const cur = parseLabProgress(read());
  const prev = cur[kind][id];
  const first = passed && !prev?.passed;
  const next: LabProgress = {
    ...cur,
    [kind]: {
      ...cur[kind],
      [id]: {
        passed: Boolean(prev?.passed) || passed,
        at: first || !prev ? new Date().toISOString() : prev.at,
        attempts: (prev?.attempts ?? 0) + 1,
      },
    },
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 保存できない環境では画面内の状態だけで続行 */
  }
  emit();
  return first;
}

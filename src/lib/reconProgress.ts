import { useSyncExternalStore } from "react";

/**
 * 隠しページ /shadow-lab の発見記録。localStorage に、型ガード付きで保存する。
 * 称号は、5 軸スコアには一切影響しない「おまけの実績」。判定は、この端末の中だけで完結する（認証ではない）。
 */
export interface ReconState {
  /** /shadow-lab を訪れた */
  reconMasterUnlocked: boolean;
  /** ミニ CTF の正解（Q1〜Q3） */
  ctf: { q1: boolean; q2: boolean; q3: boolean };
}

const KEY = "secverify_recon_v1";
const EMPTY: ReconState = { reconMasterUnlocked: false, ctf: { q1: false, q2: false, q3: false } };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export const RECON_MASTER_TITLE = "🕵️ Recon Master（LP 隠し導線を特定）";
export const CTF_FINISHER_TITLE = "🏴‍☠️ Shadow CTF Finisher";

export function parseRecon(raw: string | null): ReconState {
  if (!raw) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p)) return EMPTY;
    const ctf = isObj(p.ctf) ? p.ctf : {};
    const t = (v: unknown) => v === true;
    const unlocked = t(p.reconMasterUnlocked);
    return { reconMasterUnlocked: unlocked, ctf: { q1: unlocked && t(ctf.q1), q2: unlocked && t(ctf.q2), q3: unlocked && t(ctf.q3) } };
  } catch {
    return EMPTY;
  }
}

/** 獲得済みのシークレット称号（未発見なら空配列。ネタバレ防止のため、画面側は空のとき何も出さない） */
export function secretBadges(s: ReconState): string[] {
  const out: string[] = [];
  if (s.reconMasterUnlocked) out.push(RECON_MASTER_TITLE);
  if (s.reconMasterUnlocked && s.ctf.q1 && s.ctf.q2 && s.ctf.q3) out.push(CTF_FINISHER_TITLE);
  return out;
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: ReconState = EMPTY;

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): ReconState {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseRecon(raw);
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

export function useRecon(): ReconState {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

function write(next: ReconState) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 保存できない環境では、画面内の表示だけ */
  }
  emit();
}

export function markReconVisited(): void {
  const cur = parseRecon(read());
  if (cur.reconMasterUnlocked) return;
  write({ ...cur, reconMasterUnlocked: true });
}

export function markCtfSolved(q: "q1" | "q2" | "q3"): void {
  const cur = parseRecon(read());
  write({ reconMasterUnlocked: true, ctf: { ...cur.ctf, [q]: true } });
}

import { useSyncExternalStore } from "react";

/** イベント限定バッジ。実力（全問正解）でのみ付与する。型ガード付きで localStorage に保存する。 */
export interface EventBadge {
  at: string;
  badgeTitle: string;
  roundLabel: string;
}

export type EventBadges = Record<string, EventBadge>;

const KEY = "secverify_events_v1";
const EMPTY: EventBadges = {};
const ID_RE = /^[a-z0-9-]{1,40}$/;
const BAD = new Set(["__proto__", "constructor", "prototype"]);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

export function parseEventBadges(raw: string | null): EventBadges {
  if (!raw) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p) || !isObj(p.badges)) return EMPTY;
    const out: EventBadges = {};
    for (const k of Object.keys(p.badges)) {
      if (BAD.has(k) || !ID_RE.test(k)) continue;
      const e = p.badges[k];
      if (!isObj(e)) continue;
      const at = str(e.at, 40);
      const badgeTitle = str(e.badgeTitle, 80);
      const roundLabel = str(e.roundLabel, 20);
      if (!at || Number.isNaN(new Date(at).getTime()) || !badgeTitle || !roundLabel) continue;
      out[k] = { at, badgeTitle, roundLabel };
    }
    return out;
  } catch {
    return EMPTY;
  }
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: EventBadges = EMPTY;

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): EventBadges {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseEventBadges(raw);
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

export function useEventBadges(): EventBadges {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

/** 全問クリアでバッジを付与する。戻り値は「今回が初めての獲得か」 */
export function awardEventBadge(eventId: string, badgeTitle: string, roundLabel: string): boolean {
  if (!ID_RE.test(eventId) || BAD.has(eventId)) return false;
  const cur = parseEventBadges(read());
  if (cur[eventId]) return false;
  const next: EventBadges = { ...cur, [eventId]: { at: new Date().toISOString(), badgeTitle: badgeTitle.slice(0, 80), roundLabel: roundLabel.slice(0, 20) } };
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ badges: next }));
  } catch {
    /* 保存できない環境では画面内の表示だけ */
  }
  emit();
  return true;
}

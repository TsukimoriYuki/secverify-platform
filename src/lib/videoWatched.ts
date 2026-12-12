import { useSyncExternalStore } from "react";
import { LESSON_VIDEO_IDS } from "@/data/lessonVideos";

/**
 * 視聴済みの学習動画（localStorage）。端末の中だけで完結し、認証ではない。
 * 保存形式は { watched: { "<動画ID>": true } }。動画 ID は許可リスト（LESSON_VIDEO_IDS）にあるものだけを読む。
 * プロトタイプ汚染対策として、キーは hasOwnProperty で確認し、__proto__ などは許可リスト外なので無視される。
 */
export const WATCHED_VIDEOS_KEY = "secverify_watched_videos_v1";
export type WatchedState = { watched: Record<string, boolean> };
const EMPTY: WatchedState = { watched: {} };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseWatched(raw: string | null): WatchedState {
  if (!raw || raw.length > 4000) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p) || !isObj(p.watched)) return EMPTY;
    const w = p.watched;
    const watched: Record<string, boolean> = {};
    for (const id of LESSON_VIDEO_IDS) if (Object.prototype.hasOwnProperty.call(w, id) && w[id] === true) watched[id] = true;
    return { watched };
  } catch {
    return EMPTY;
  }
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: WatchedState = EMPTY;
function read(): string | null {
  try {
    return window.localStorage.getItem(WATCHED_VIDEOS_KEY);
  } catch {
    return null;
  }
}
function getSnapshot(): WatchedState {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parseWatched(raw);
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
export function useWatchedVideos(): WatchedState {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}
export function markVideoWatched(id: string): void {
  if (!LESSON_VIDEO_IDS.includes(id)) return;
  const cur = parseWatched(read());
  if (cur.watched[id]) return;
  const next: WatchedState = { watched: { ...cur.watched, [id]: true } };
  try {
    window.localStorage.setItem(WATCHED_VIDEOS_KEY, JSON.stringify(next));
  } catch {
    /* 保存できない環境では、画面内の表示だけ */
  }
  emit();
}

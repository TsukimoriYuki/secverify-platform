import { useSyncExternalStore } from "react";

/**
 * パケット解析ラボ（/pcap-lab）の進捗。localStorage に、型ガード付きで保存する。
 * 判定は端末の中だけで完結する（認証ではない）。固定の 5 キーだけを読み、それ以外は無視する。
 */
export type PcapLabId = "m1" | "m2" | "m3" | "m4" | "m5";
export interface PcapLabState {
  solved: Record<PcapLabId, boolean>;
}

/** ミッション本文・エンジンは /pcap-lab でだけ読み込む。ここは、マイページ等から使う軽い部分だけ */
export const PCAP_LAB_TOTAL = 5;
export const PCAP_LAB_BADGE = "🦈 Packet Forensics Operator";
export const PCAP_LAB_KEY = "secverify_pcap_lab_v1";
const IDS: PcapLabId[] = ["m1", "m2", "m3", "m4", "m5"];
const EMPTY: PcapLabState = { solved: { m1: false, m2: false, m3: false, m4: false, m5: false } };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parsePcapLab(raw: string | null): PcapLabState {
  if (!raw) return EMPTY;
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p) || !isObj(p.solved)) return EMPTY;
    const s = p.solved;
    const get = (k: PcapLabId) => Object.prototype.hasOwnProperty.call(s, k) && s[k] === true;
    return { solved: { m1: get("m1"), m2: get("m2"), m3: get("m3"), m4: get("m4"), m5: get("m5") } };
  } catch {
    return EMPTY;
  }
}

export function pcapLabCount(s: PcapLabState): number {
  return IDS.filter((id) => s.solved[id]).length;
}

/** スキルシート・マイページに出す行（未着手なら空。5/5 でバッジを追加）。5 軸のスコアには影響しない */
export function pcapLabLines(s: PcapLabState): string[] {
  const n = pcapLabCount(s);
  if (n === 0) return [];
  const out = [`🦈 パケット解析ラボ ${n}/${PCAP_LAB_TOTAL} クリア`];
  if (n === PCAP_LAB_TOTAL) out.push(PCAP_LAB_BADGE);
  return out;
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: PcapLabState = EMPTY;

function read(): string | null {
  try {
    return window.localStorage.getItem(PCAP_LAB_KEY);
  } catch {
    return null;
  }
}
function getSnapshot(): PcapLabState {
  const raw = read();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = parsePcapLab(raw);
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

export function usePcapLab(): PcapLabState {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

export function markPcapLabSolved(id: PcapLabId): void {
  const cur = parsePcapLab(read());
  const next: PcapLabState = { solved: { ...cur.solved, [id]: true } };
  try {
    window.localStorage.setItem(PCAP_LAB_KEY, JSON.stringify(next));
  } catch {
    /* 保存できない環境では、画面内の表示だけ */
  }
  emit();
}

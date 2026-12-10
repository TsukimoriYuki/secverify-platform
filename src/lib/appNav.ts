import { useEffect } from "react";

/**
 * 画面を横断する遷移リクエスト（用語辞書の「関連演習を試す」、足場 UI の橋渡しボタンなど）。
 * 各コンポーネントがシェアの状態を直接持たなくて済むよう、ウィンドウイベントで PlatformShell へ伝える。
 */
export type NavAction =
  | { kind: "lab"; tab: "patch" | "burp"; index?: number }
  | { kind: "audit"; id: string }
  | { kind: "stage"; id: "0-1" | "1-2" | "2-1" | "3-1" }
  | { kind: "incident" };

const EVENT = "secverify:navigate";

/** 実戦ラボへ飛ぶときの「開く問題」。SandboxHub が表示時に 1 度だけ受け取る */
let pendingLab: { tab: "patch" | "burp"; index: number } | null = null;

/** render 中に呼んでも安全（消費しない）。使い終わったら clearPendingLab() */
export function peekPendingLab(): { tab: "patch" | "burp"; index: number } | null {
  return pendingLab;
}

export function clearPendingLab(): void {
  pendingLab = null;
}

export function requestNavigate(action: NavAction): void {
  if (typeof window === "undefined") return;
  if (action.kind === "lab") pendingLab = { tab: action.tab, index: action.index ?? 0 };
  window.dispatchEvent(new CustomEvent<NavAction>(EVENT, { detail: action }));
}

export function useNavigateListener(handler: (a: NavAction) => void): void {
  useEffect(() => {
    const fn = (e: Event) => {
      const d = (e as CustomEvent<NavAction>).detail;
      if (d && typeof d === "object" && typeof d.kind === "string") handler(d);
    };
    window.addEventListener(EVENT, fn);
    return () => window.removeEventListener(EVENT, fn);
  }, [handler]);
}

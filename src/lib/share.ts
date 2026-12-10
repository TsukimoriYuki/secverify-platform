import type { PlayableStageId, ViewTab } from "@/types/platform";

/**
 * シェア導線のユーティリティ。
 *
 * X はシェアされた「ページ」の og:image / twitter:card を読んでカードを展開する。
 * 画像URL（/api/og?...）を直接シェアしてもカードにはならないため、
 * シェアURLは必ず /s/... のシェア用ページを指し、そのページの generateMetadata が
 * /api/og の画像を og:image として宣言する。
 */

const PLAYABLE_STAGE_IDS: readonly PlayableStageId[] = ["0-1", "1-2", "2-1", "3-1"];

export function isPlayableStageId(value: string): value is PlayableStageId {
  return (PLAYABLE_STAGE_IDS as readonly string[]).includes(value);
}

export type ShareTarget =
  | { kind: "stage"; stageId: PlayableStageId }
  | { kind: "audit"; auditId: string }
  | { kind: "incident" };

/** シェア用ページ（OGPメタタグを持つページ）のパス */
export function sharePagePath(target: ShareTarget): string {
  switch (target.kind) {
    case "stage":
      return `/s/stage/${target.stageId}`;
    case "audit":
      return `/s/audit/${target.auditId}`;
    case "incident":
      return "/s/incident";
  }
}

/** シェア用ページから本体アプリの該当画面へ戻るためのディープリンク */
export function appDeepLinkPath(target: ShareTarget): string {
  switch (target.kind) {
    case "stage":
      return `/?stage=${target.stageId}`;
    case "audit":
      return `/?audit=${target.auditId}`;
    case "incident":
      return "/?tab=portfolio";
  }
}

/** ポートフォリオのカルテ行（id 規約: cwe-live-stage-*, cwe-live-pr-*, cwe-live-inc-*）からシェア先を求める */
export function shareTargetForPortfolioEntry(entryId: string): ShareTarget | null {
  const stage = entryId.match(/^cwe-live-stage-(.+)$/);
  if (stage && isPlayableStageId(stage[1])) return { kind: "stage", stageId: stage[1] };
  const audit = entryId.match(/^cwe-live-pr-(\d+)$/);
  if (audit) return { kind: "audit", auditId: audit[1] };
  if (entryId.startsWith("cwe-live-inc-")) return { kind: "incident" };
  return null;
}

export interface DeepLink {
  tab: ViewTab | null;
  stageId: string | null;
  auditId: string | null;
  hasTarget: boolean;
}

/** `?stage=2-1` / `?audit=041` / `?tab=portfolio` を解釈する（未知の値は無視） */
export function parseDeepLink(search: string): DeepLink {
  const sp = new URLSearchParams(search);
  const stage = sp.get("stage");
  const audit = sp.get("audit");
  const tab = sp.get("tab");

  if (stage && isPlayableStageId(stage)) {
    return { tab: "learn", stageId: stage, auditId: null, hasTarget: true };
  }
  if (audit && /^\d{3}$/.test(audit)) {
    return { tab: "pr-audit", stageId: null, auditId: audit, hasTarget: true };
  }
  if (tab === "home" || tab === "mypage" || tab === "map" || tab === "learn" || tab === "pr-audit" || tab === "portfolio" || tab === "sandbox") {
    return { tab, stageId: null, auditId: null, hasTarget: true };
  }
  return { tab: null, stageId: null, auditId: null, hasTarget: false };
}

/** OGP 画像URL（/api/og）。文言はサーバー側で type/id から解決される */
export function buildOgImagePath(target?: ShareTarget): string {
  if (!target) return "/api/og?type=home";
  switch (target.kind) {
    case "stage":
      return `/api/og?type=stage&id=${encodeURIComponent(target.stageId)}`;
    case "audit":
      return `/api/og?type=audit&id=${encodeURIComponent(target.auditId)}`;
    case "incident":
      return "/api/og?type=incident";
  }
}

/**
 * X の投稿画面URL。url にはシェア用ページ（/s/...）の絶対URLを入れる。
 * クライアントからのみ呼ぶ想定（現在のオリジンを使う）。
 */
export function buildXIntentUrl(text: string, target?: ShareTarget): string {
  const sp = new URLSearchParams();
  sp.set("text", text);
  if (target) {
    const origin =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ||
      (typeof window !== "undefined" ? window.location.origin : "");
    sp.set("url", `${origin}${sharePagePath(target)}`);
  }
  return `https://x.com/intent/tweet?${sp.toString()}`;
}

/**
 * 公開URLの決定順:
 * 1. NEXT_PUBLIC_SITE_URL（本番ドメインを明示）
 * 2. VERCEL_PROJECT_PRODUCTION_URL（Vercel の本番ドメイン）
 * 3. ローカル開発用 http://localhost:3000
 */
export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

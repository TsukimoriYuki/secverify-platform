import type { PlayableStageId, PracticeSub, ViewTab } from "@/types/platform";

/**
 * シェア導線のユーティリティ。
 *
 * X はシェアされた「ページ」の og:image / twitter:card を読んでカードを展開する。
 * 画像URL（/api/og?...）を直接シェアしてもカードにはならないため、
 * シェアURLは必ず /s/... のシェア用ページを指し、そのページの generateMetadata が
 * /og/*.png（事前生成した静的画像）を og:image として宣言する。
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
      return "/?tab=incident";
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
  /** 演習タブのサブビュー（tab が practice のとき） */
  sub: PracticeSub | null;
  stageId: string | null;
  auditId: string | null;
  hasTarget: boolean;
}

/** 旧タブ名（〜v2.0 Sprint 2）→ 新しい 5 タブ＋サブビューへの対応表 */
const LEGACY_TABS: Record<string, { tab: ViewTab; sub: PracticeSub | null }> = {
  home: { tab: "home", sub: null },
  mypage: { tab: "mypage", sub: null },
  learn: { tab: "learn", sub: null },
  path: { tab: "learn", sub: null },
  map: { tab: "learn", sub: null },
  study: { tab: "learn", sub: null },
  practice: { tab: "practice", sub: "lab" },
  sandbox: { tab: "practice", sub: "lab" },
  lab: { tab: "practice", sub: "lab" },
  "pr-audit": { tab: "practice", sub: "audit" },
  audit: { tab: "practice", sub: "audit" },
  portfolio: { tab: "practice", sub: "incident" },
  incident: { tab: "practice", sub: "incident" },
  stages: { tab: "practice", sub: "stages" },
  event: { tab: "event", sub: null },
};

const SUBS: readonly string[] = ["lab", "audit", "incident", "stages"];

/** `?stage=2-1` / `?audit=041` / `?tab=...`（旧名も可）を解釈する（未知の値は無視） */
export function parseDeepLink(search: string): DeepLink {
  const sp = new URLSearchParams(search);
  const stage = sp.get("stage");
  const audit = sp.get("audit");
  const tab = sp.get("tab");
  const sub = sp.get("sub");

  if (stage && isPlayableStageId(stage)) {
    return { tab: "practice", sub: "stages", stageId: stage, auditId: null, hasTarget: true };
  }
  if (audit && /^\d{3}$/.test(audit)) {
    return { tab: "practice", sub: "audit", stageId: null, auditId: audit, hasTarget: true };
  }
  if (tab && Object.prototype.hasOwnProperty.call(LEGACY_TABS, tab)) {
    const m = LEGACY_TABS[tab];
    const s = m.tab === "practice" && sub && SUBS.includes(sub) ? (sub as PracticeSub) : m.sub;
    return { tab: m.tab, sub: s, stageId: null, auditId: null, hasTarget: true };
  }
  return { tab: null, sub: null, stageId: null, auditId: null, hasTarget: false };
}

/** OGP 画像URL（scripts/generate-og.mjs で事前生成した /og/*.png。静的エクスポートのため動的ルートは使わない） */
export function buildOgImagePath(target?: ShareTarget): string {
  if (!target) return "/og/home.png";
  switch (target.kind) {
    case "stage":
      return `/og/stage-${target.stageId}.png`;
    case "audit":
      return `/og/audit-${target.auditId}.png`;
    case "incident":
      return "/og/incident.png";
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

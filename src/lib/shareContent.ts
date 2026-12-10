import { CURRICULUM_STAGES, STAGE_DIGEST_MAP } from "@/data/curriculumData";
import { PR_AUDIT_INDEX } from "@/data/prAuditIndex";
import { INCIDENT_META } from "@/data/challengeData";
import { appDeepLinkPath, isPlayableStageId, type ShareTarget } from "@/lib/share";

/**
 * シェア用ページ（/s/...）と OGP 画像（/api/og）が共通で使う表示内容。
 * 画像の文言はクエリ文字列ではなくサーバー側のデータから引くため、
 * 任意の文言入りの「SecVerify 公式風画像」を第三者が生成することはできない。
 */
export interface ShareContent {
  /** og:title / <title>（日本語、サイト名入り） */
  title: string;
  /** 着地ページの見出し（日本語、サイト名なし） */
  heading: string;
  /** og:description / ページ本文（日本語） */
  description: string;
  /** OGP 画像の右上バッジ（ASCII） */
  badge: string;
  /** OGP 画像のコード表示（例: CWE-639） */
  code: string;
  /** OGP 画像の大見出し（ASCII） */
  headline: string;
  /** OGP 画像の補足行（ASCII） */
  subline: string;
  /** 本体アプリ内の該当画面 */
  ctaHref: string;
  ctaLabel: string;
  /** /api/og のクエリ */
  ogQuery: string;
}

export const HOME_SHARE_CONTENT: ShareContent = {
  title: "SecVerify | 攻撃して、直して、AIに守らせる。実務Webセキュリティ演習",
  heading: "攻撃して、直して、AIに守らせる。実務Webセキュリティ演習",
  description:
    "ログイン不要・ブラウザだけで、実際の脆弱性を「攻撃 → やさしい解説 → 修正Diffの3択 → AI向け防御ルール」の順で体験。PR監査とインシデント調査も無料で試せます。",
  badge: "HANDS-ON WEB SECURITY",
  code: "SecVerify",
  headline: "Attack it. Fix it. Make your AI guard it.",
  subline: "Labs · 1-line PR audits · Incident response — no login required",
  ctaHref: "/",
  ctaLabel: "演習を始める",
  ogQuery: "type=home",
};

export function getShareContent(target: ShareTarget): ShareContent | null {
  switch (target.kind) {
    case "stage": {
      if (!isPlayableStageId(target.stageId)) return null;
      const meta = CURRICULUM_STAGES.find((s) => s.id === target.stageId);
      const digest = STAGE_DIGEST_MAP[target.stageId];
      if (!meta || !digest) return null;
      const primaryCode = digest.cweCode.split(" ")[0];
      return {
        title: `${meta.title} | SecVerify Stage ${meta.id}`,
        heading: meta.title,
        description: `${meta.summary} — 攻撃の再現から修正Diffの選択、AI向け防御ルールの持ち帰りまで、ブラウザだけで約5〜10分。`,
        badge: `LAB COMPLETED · STAGE ${meta.id}`,
        code: primaryCode,
        headline: digest.ogTitle,
        subline: "Reproduced the attack, chose the server-side fix, exported an AI guard rule",
        ctaHref: appDeepLinkPath(target),
        ctaLabel: `Stage ${meta.id} に挑戦する`,
        ogQuery: `type=stage&id=${encodeURIComponent(meta.id)}`,
      };
    }
    case "audit": {
      const c = PR_AUDIT_INDEX.find((a) => a.id === target.auditId);
      if (!c) return null;
      return {
        title: `${c.auditNumber}: このPRの脆弱な1行を見抜けるか | SecVerify`,
        heading: `${c.auditNumber}: このPRの脆弱な1行を見抜けるか`,
        description: `${c.cweCode}（${c.cweShort}）が紛れたプルリクエストを読み、マージ前に危険な1行を特定して差し戻す1問完結のコードレビュー演習です。`,
        badge: `DAILY PR AUDIT #${c.id}`,
        code: c.cweCode,
        headline: c.cweShort,
        subline: "Spotted the vulnerable line and requested changes before merge",
        ctaHref: appDeepLinkPath(target),
        ctaLabel: `PR監査 #${c.id} に挑戦する`,
        ogQuery: `type=audit&id=${encodeURIComponent(c.id)}`,
      };
    }
    case "incident":
      return {
        title: `${INCIDENT_META.id} インシデント調査 | SecVerify`,
        heading: `${INCIDENT_META.id}: ログとPCAPから侵害の全体像を特定せよ`,
        description:
          "nginx のアクセスログとパケットキャプチャ（PCAP）から、攻撃元・侵害されたエンドポイント・持ち出されたデータを特定し、CSIRT 報告書にまとめる調査演習です。",
        badge: `INCIDENT RESPONSE · ${INCIDENT_META.id}`,
        code: INCIDENT_META.mitreAttack,
        headline: "Traced the breach from logs & PCAP",
        subline: "Attacker IP · compromised endpoint · exfiltrated data · containment",
        ctaHref: appDeepLinkPath(target),
        ctaLabel: "インシデント調査に挑戦する",
        ogQuery: "type=incident",
      };
  }
}

/** /api/og のクエリから表示内容を解決する（未知の値はホーム用にフォールバック） */
export function resolveOgContent(searchParams: URLSearchParams): ShareContent {
  const type = searchParams.get("type");
  const id = searchParams.get("id") ?? "";
  let content: ShareContent | null = null;
  if (type === "stage" && isPlayableStageId(id))
    content = getShareContent({ kind: "stage", stageId: id });
  else if (type === "audit") content = getShareContent({ kind: "audit", auditId: id });
  else if (type === "incident") content = getShareContent({ kind: "incident" });
  return content ?? HOME_SHARE_CONTENT;
}

/** ogQuery（type=audit&id=041 など）→ 事前生成した静的画像のパス（/og/audit-041.png） */
export function ogImageFile(ogQuery: string): string {
  const p = new URLSearchParams(ogQuery);
  const type = p.get("type") ?? "home";
  const id = p.get("id");
  return `/og/${id ? `${type}-${id}` : type}.png`;
}

/** シェア用ページの Metadata（og:image / twitter:card=summary_large_image） */
export function buildShareMetadata(content: ShareContent, pagePath: string) {
  const image = {
    url: ogImageFile(content.ogQuery),
    width: 1200,
    height: 630,
    alt: `${content.code} — ${content.headline}`,
  };
  return {
    title: content.title,
    description: content.description,
    alternates: { canonical: pagePath },
    openGraph: {
      type: "website" as const,
      siteName: "SecVerify",
      locale: "ja_JP",
      url: pagePath,
      title: content.title,
      description: content.description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image" as const,
      title: content.title,
      description: content.description,
      images: [image.url],
    },
  };
}

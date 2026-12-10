import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShareLanding } from "@/components/share/ShareLanding";
import { buildShareMetadata, getShareContent } from "@/lib/shareContent";
import { sharePagePath } from "@/lib/share";
import { PR_AUDIT_INDEX } from "@/data/prAuditIndex";

// シェア用の着地ページは X から直接開かれる。アプリ内のクライアント遷移で
// App Shell を共有する必要がないため、params を待つブロッキング描画でよい。
export const instant = false;

export function generateStaticParams() {
  return PR_AUDIT_INDEX.map((c) => ({ auditId: c.id }));
}

function resolve(auditId: string) {
  const target = { kind: "audit" as const, auditId };
  const content = getShareContent(target);
  return content ? { target, content } : null;
}

export async function generateMetadata(
  props: PageProps<"/s/audit/[auditId]">
): Promise<Metadata> {
  const { auditId } = await props.params;
  const resolved = resolve(auditId);
  if (!resolved) return {};
  return buildShareMetadata(resolved.content, sharePagePath(resolved.target));
}

export default async function AuditSharePage(props: PageProps<"/s/audit/[auditId]">) {
  const { auditId } = await props.params;
  const resolved = resolve(auditId);
  if (!resolved) notFound();
  return <ShareLanding content={resolved.content} />;
}

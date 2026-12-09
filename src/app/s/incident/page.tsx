import type { Metadata } from "next";
import { ShareLanding } from "@/components/share/ShareLanding";
import { buildShareMetadata, getShareContent } from "@/lib/shareContent";
import { sharePagePath } from "@/lib/share";

const target = { kind: "incident" as const };
const content = getShareContent(target)!;

export const metadata: Metadata = buildShareMetadata(content, sharePagePath(target));

export default function IncidentSharePage() {
  return <ShareLanding content={content} />;
}

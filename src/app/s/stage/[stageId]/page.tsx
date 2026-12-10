import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShareLanding } from "@/components/share/ShareLanding";
import { buildShareMetadata, getShareContent } from "@/lib/shareContent";
import { isPlayableStageId, sharePagePath } from "@/lib/share";
import type { PlayableStageId } from "@/types/platform";

const STAGE_IDS: PlayableStageId[] = ["0-1", "1-2", "2-1", "3-1"];


export function generateStaticParams() {
  return STAGE_IDS.map((stageId) => ({ stageId }));
}

function resolve(stageId: string) {
  if (!isPlayableStageId(stageId)) return null;
  const target = { kind: "stage" as const, stageId };
  const content = getShareContent(target);
  return content ? { target, content } : null;
}

export async function generateMetadata(
  props: PageProps<"/s/stage/[stageId]">
): Promise<Metadata> {
  const { stageId } = await props.params;
  const resolved = resolve(stageId);
  if (!resolved) return {};
  return buildShareMetadata(resolved.content, sharePagePath(resolved.target));
}

export default async function StageSharePage(props: PageProps<"/s/stage/[stageId]">) {
  const { stageId } = await props.params;
  const resolved = resolve(stageId);
  if (!resolved) notFound();
  return <ShareLanding content={resolved.content} />;
}

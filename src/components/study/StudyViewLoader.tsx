"use client";

import { useEffect, useState } from "react";
import type { StudyModule } from "@/data/studyData";
import { StudyView } from "@/components/study/StudyView";

type Props = Omit<React.ComponentProps<typeof StudyView>, "def"> & { studyId: string };

/** 教育モジュール本体（約 0.6MB のスライド・本文）は、開いたときに初めて読み込む。 */
export function StudyViewLoader({ studyId, ...rest }: Props) {
  const [loaded, setLoaded] = useState<StudyModule | null>(null);
  useEffect(() => {
    let alive = true;
    import("@/data/studyData").then((m) => {
      if (alive) setLoaded(m.getStudy(studyId));
    });
    return () => {
      alive = false;
    };
  }, [studyId]);

  // 切り替え直後に、前のモジュールを一瞬見せない
  if (!loaded || loaded.id !== studyId) {
    return (
      <div className="px-6 py-16 text-center text-sm text-[#475569]" role="status" aria-live="polite">
        教材を読み込み中…
      </div>
    );
  }
  return <StudyView def={loaded} {...rest} />;
}

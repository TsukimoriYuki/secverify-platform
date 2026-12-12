"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, Film } from "lucide-react";
import { getLessonVideo } from "@/data/lessonVideos";
import { markVideoWatched, useWatchedVideos } from "@/lib/videoWatched";

interface Props {
  videoId: string;
  /** collapsible: ラボ・学習モジュール用（初期は閉じる） / card: LP 用（ポスター付きカード） */
  variant: "collapsible" | "card";
  /** 背景に合わせた配色。LP は dark、ラボ・学習は light */
  tone?: "dark" | "light";
}

/** 動画は preload="none"。再生ボタンを押すまで本体を取得しない。折りたたみ式は、開くまで <video> 自体を描画しない */
function Player({ videoId, tone }: { videoId: string; tone: "dark" | "light" }) {
  const v = getLessonVideo(videoId);
  if (!v) return null;
  return (
    <video
      className={`block aspect-video w-full max-w-full rounded-lg ${tone === "dark" ? "bg-black" : "bg-slate-900"}`}
      controls
      preload="none"
      playsInline
      controlsList="nodownload"
      poster={v.posterPath}
      aria-label={v.title}
      onPlay={() => markVideoWatched(v.id)}
      onEnded={() => markVideoWatched(v.id)}
    >
      <source src={v.videoPath} type="video/mp4" />
      お使いのブラウザは動画の再生に対応していません。
    </video>
  );
}

export function LessonVideoPlayer({ videoId, variant, tone = "light" }: Props) {
  const v = getLessonVideo(videoId);
  const watched = useWatchedVideos().watched[videoId] === true;
  const [open, setOpen] = useState(false);
  if (!v) return null;
  const dark = tone === "dark";
  const badge = watched ? (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${dark ? "bg-emerald-400/15 text-emerald-300" : "bg-emerald-50 text-emerald-700"}`}>
      <CheckCircle2 className="h-3 w-3" aria-hidden /> 視聴済み
    </span>
  ) : null;

  if (variant === "card") {
    return (
      <div className={`min-w-0 max-w-full space-y-3 rounded-xl border p-4 ${dark ? "border-white/10 bg-sv-1" : "border-slate-200 bg-white"}`} data-lesson-video={v.id}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-xs font-mono ${dark ? "text-cyan-300" : "text-[#2563EB]"}`}>🎬 {v.durationLabel}</span>
          {badge}
        </div>
        <Player videoId={v.id} tone={tone} />
        <div className="min-w-0">
          <h3 className={`text-base font-semibold ${dark ? "text-zinc-50" : "text-[#0F172A]"}`}>{v.title}</h3>
          <p className={`mt-1 text-sm leading-relaxed ${dark ? "text-zinc-400" : "text-[#475569]"}`}>{v.description}</p>
        </div>
      </div>
    );
  }

  const panelId = `lesson-video-${v.id}`;
  return (
    <div className={`min-w-0 max-w-full rounded-lg border ${dark ? "border-white/10 bg-sv-1" : "border-slate-200 bg-white"}`} data-lesson-video={v.id}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className={`flex w-full min-w-0 cursor-pointer items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold ${dark ? "text-zinc-100" : "text-[#0F172A]"}`}
      >
        <Film className={`h-4 w-4 shrink-0 ${dark ? "text-cyan-300" : "text-[#2563EB]"}`} aria-hidden />
        <span className="min-w-0 flex-1 truncate">🎬 3分解説動画を見る<span className={`ml-2 text-xs font-normal ${dark ? "text-zinc-400" : "text-[#64748B]"}`}>{v.durationLabel}</span></span>
        {badge}
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div id={panelId} className="space-y-2 px-3 pb-3">
          <Player videoId={v.id} tone={tone} />
          <p className={`text-xs leading-relaxed ${dark ? "text-zinc-400" : "text-[#475569]"}`}>{v.title} — {v.description}</p>
        </div>
      )}
    </div>
  );
}

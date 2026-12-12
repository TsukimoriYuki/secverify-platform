/** サイト最下部の控えめなブランドクレジット（背景が白でも黒でも馴染むよう、枠線と半透明の文字色だけで構成） */
export function SiteCredit() {
  return (
    <footer className="border-t border-slate-500/20 bg-sv-0 px-4 py-4 text-center">
      <a
        href="https://x.com/MyAIofficial_A"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-xs text-zinc-500 transition-colors hover:text-zinc-300"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/myai-logo.png"
          alt=""
          width={22}
          height={22}
          className="h-[22px] w-[22px] rounded border border-white/15 object-cover"
        />
        <span>Built by MY AI</span>
      </a>
    </footer>
  );
}

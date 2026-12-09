import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import type { ShareContent } from "@/lib/shareContent";

/**
 * シェアされたリンクの着地ページ。X のクローラーはここの og:* / twitter:* を読み、
 * 人間の訪問者は CTA から本体アプリの該当演習へ進む。
 */
export function ShareLanding({ content }: { content: ShareContent }) {
  return (
    <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-xl space-y-8">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
          <span className="w-6 h-6 rounded bg-[#2563EB] text-white text-xs flex items-center justify-center">
            S
          </span>
          SecVerify
        </Link>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-[#2563EB]">{content.code}</span>
            <span className="text-[#94A3B8]">·</span>
            <span className="text-[#64748B]">{content.badge}</span>
          </div>
          <h1 className="text-2xl font-semibold leading-snug text-[#0F172A]">{content.heading}</h1>
          <p className="text-sm leading-relaxed text-[#475569]">{content.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <Link
            href={content.ctaHref}
            className="h-10 px-5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium inline-flex items-center gap-2"
          >
            {content.ctaLabel}
            <ArrowRight className="w-4 h-4" />
          </Link>
          <span className="text-xs text-[#64748B]">ログイン不要・無料・ブラウザだけで完結</span>
        </div>

        <p className="pt-6 border-t border-slate-200 text-xs leading-relaxed text-[#64748B] flex items-start gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          演習はすべてブラウザ内の模擬環境で完結します。学んだ手法を、許可のない第三者のシステムに試すことは不正アクセス禁止法等に抵触するおそれがあります。
        </p>
      </div>
    </main>
  );
}

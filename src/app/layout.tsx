import type { Metadata } from "next";
import { Inter, Noto_Sans_JP, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { buildShareMetadata, HOME_SHARE_CONTENT } from "@/lib/shareContent";
import { getSiteUrl } from "@/lib/share";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const notoSansJP = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const homeShare = buildShareMetadata(HOME_SHARE_CONTENT, "/");

export const metadata: Metadata = {
  // og:image などを絶対URLにするための基準。本番では NEXT_PUBLIC_SITE_URL を設定する。
  metadataBase: new URL(getSiteUrl()),
  ...homeShare,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${inter.variable} ${notoSansJP.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#FFFFFF] text-[#0F172A] font-sans selection:bg-[#2563EB]/15 selection:text-[#0F172A]">
        {children}
      </body>
    </html>
  );
}

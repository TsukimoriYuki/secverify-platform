import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy。
 * - script-src の 'unsafe-inline' について（nonce 化を実機で試した結果）:
 *   nonce 付き CSP は、リクエストごとの動的描画が前提（Next.js 公式: PPR とは非互換）。本プロジェクトは
 *   cacheComponents / Partial Prerendering と静的な共有ページを使うため、proxy.ts で nonce を発行しても、
 *   事前生成された HTML のインライン script / チャンク読み込みに nonce が付かず、水和が止まった
 *   （本番ビルドで script-src 違反を確認）。そのため、安全にフォールバックして 'unsafe-inline' を残している。
 *   その代わり、object-src 'none'・base-uri・form-action・frame-ancestors で被害を絞っている。
 *   動的描画へ移行する際は、proxy.ts で nonce を発行し、この行から 'unsafe-inline' を外す。
 * - 開発時のみ、HMR / React のデバッグに 'unsafe-eval' と ws: を許可する。
 * - style は Tailwind / next/font / 動的な style 属性のため 'unsafe-inline' を許可。
 * - Canvas / WebGL は img-src の data: blob: と worker-src blob: で動作する（外部への接続は無し）。
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self'",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/** HSTS は本番（HTTPS 配信）のみ。開発時の localhost に付けると、ブラウザに HTTPS を強制されて開発が壊れる */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
  { key: "Content-Security-Policy", value: csp },
];

const nextConfig: NextConfig = {
  /**
   * Cloudflare Pages（静的ホスティング）向けに out/ へ静的エクスポートする。
   * 本番のセキュリティヘッダは headers() ではなく public/_headers（out/_headers）で配信する。
   */
  output: "export",
  images: { unoptimized: true },
  /** X-Powered-By: Next.js を出さない（使用技術の露出を止める） */
  poweredByHeader: false,
  // cacheComponents / partialPrefetching は output: "export" と併用できないため無効（全ページ静的書き出し）
  /** output: "export" では headers() が本番出力に効かない。開発サーバー（next dev）のときだけ有効にする */
  ...(isDev
    ? {
        async headers() {
          return [{ source: "/:path*", headers: securityHeaders }];
        },
      }
    : {}),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

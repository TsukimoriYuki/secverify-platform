import { PrAuditCase } from "@/types/platform";

export const PR_AUDIT_CASES: PrAuditCase[] = [
  // #042: Prisma $queryRawUnsafe SQL Injection
  {
    id: "042",
    auditNumber: "Daily Audit #042",
    dateLabel: "2026-12-10",
    prNumber: "#1428",
    prTitle: "feat(api): add organization webhook secret export endpoint",
    author: "k-sato",
    sourceBranch: "feat/webhook-export",
    targetBranch: "main",
    filePath: "src/app/api/webhooks/export/route.ts",
    hunkHeader: "@@ -1,3 +1,19 @@ export async function GET(req: NextRequest)",
    additions: 18,
    deletions: 2,
    description:
      "監査対応のため、組織単位で登録済みWebhookエンドポイントと署名シークレット一覧を環境別にJSON出力できるAPIを追加します。セッション認証チェックと監査ログ記録を組み込み済みです。",
    vulnerableLineNumber: 14,
    points: 100,
    cweCode: "CWE-89",
    cweShort: "SQL Injection",
    cweTitle: "Improper Neutralization of Special Elements used in an SQL Command (SQL Injection)",
    explanation:
      "14行目で Prisma の `$queryRawUnsafe` に対して、クエリパラメータ `env` を文字列補間（`${env}`）で直接連結しています。11行目で取得した `env` のホワイトリスト検証がないため、`env=prod' OR '1'='1' --` により `org_id` 条件を無効化し、他組織の `signing_secret` を全件抽出可能です。",
    safeReplacementCode: `// 安全な実装: ホワイトリスト検証 + Prisma.sql パラメータバインド
const ALLOWED_ENVS = new Set(["production", "staging"]);
if (!ALLOWED_ENVS.has(env)) {
  return NextResponse.json({ error: "INVALID_ENV" }, { status: 400 });
}
const rows = await db.$queryRaw<WebhookRow[]>\`
  SELECT id, target_url, signing_secret
  FROM webhooks
  WHERE org_id = \${orgId} AND env = \${env}
\`;`,
    cursorRuleTitle: "Parameterized SQL / Ban $queryRawUnsafe Interpolation",
    cursorRuleStack: "Next.js App Router / Prisma ORM",
    cursorRuleMarkdown: `## Security Rule: CWE-89 (Parameterized SQL / Prisma Safe Queries)
- NEVER call \`$queryRawUnsafe\` or \`$executeRawUnsafe\` with interpolated user input.
- ALWAYS use parameterized ORM query builders (\`findMany\`, \`findFirst\`) or tagged template \`$queryRaw\` / \`Prisma.sql\`.
- Validate enum-like query parameters (\`env\`, \`sortBy\`, \`order\`) against an explicit allowlist or Zod \`z.enum([...])\` before database execution.`,
    shareText: `SecVerify Daily PR Audit #042 (CWE-89: SQL Injection) を完了。\nレビュー対象PRに紛れた $queryRawUnsafe への文字列補間を見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #AppSec #CodeReview`,
    diffLines: [
      { lineNumber: 1, oldLineNumber: 1, type: "context", content: `import { NextRequest, NextResponse } from "next/server";` },
      { lineNumber: 2, oldLineNumber: 2, type: "context", content: `import { getServerSession } from "@/lib/auth/session";` },
      { lineNumber: 3, type: "add", content: `import { db } from "@/lib/db/prisma";` },
      { lineNumber: 4, type: "add", content: `import { writeAuditLog } from "@/lib/audit";` },
      { lineNumber: 5, oldLineNumber: 3, type: "context", content: `` },
      { lineNumber: 6, type: "add", content: `export async function GET(req: NextRequest) {` },
      { lineNumber: 7, type: "add", content: `  const session = await getServerSession();` },
      { lineNumber: 8, type: "add", content: `  if (!session?.user?.orgId || session.user.role !== "org_admin") {` },
      { lineNumber: 9, type: "add", content: `    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });` },
      { lineNumber: 10, type: "add", content: `  }` },
      { lineNumber: 11, type: "add", content: `  const env = req.nextUrl.searchParams.get("env") ?? "production";` },
      { lineNumber: 12, type: "add", content: `  const orgId = session.user.orgId;` },
      { lineNumber: 13, type: "add", content: `` },
      {
        lineNumber: 14,
        type: "add",
        isVulnerable: true,
        content: `  const rows = await db.$queryRawUnsafe(\`SELECT id, target_url, signing_secret FROM webhooks WHERE org_id = '\${orgId}' AND env = '\${env}'\`);`,
      },
      { lineNumber: 15, type: "add", content: `  await writeAuditLog({ actorId: session.user.id, action: "webhooks.export", orgId, env });` },
      { lineNumber: 16, type: "add", content: `  return NextResponse.json({ orgId, env, count: rows.length, webhooks: rows }, {` },
      { lineNumber: 17, type: "add", content: `    headers: { "Cache-Control": "no-store" },` },
      { lineNumber: 18, type: "add", content: `  });` },
      { lineNumber: 19, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "sqli_raw_unsafe",
        cwe: "CWE-89",
        label: "SQLインジェクション: $queryRawUnsafe への未検証クエリパラメータ文字列補間",
        description:
          "searchParams から取得した env を SQL 文字列に直接埋め込んでおり、WHERE 句改ざんによる他組織の signing_secret 抽出が可能。",
        isCorrect: true,
      },
      {
        id: "missing_csrf",
        cwe: "CWE-352",
        label: "CSRF対策不足: GET リクエストに対する CSRF トークンヘッダ検証の欠如",
        description: "状態変更を伴わない GET エンドポイントにカスタム CSRF 検証が含まれていない。",
        isCorrect: false,
      },
      {
        id: "xss_json",
        cwe: "CWE-79",
        label: "反射型XSS: NextResponse.json のレスポンスに env をエスケープせず返却",
        description: "JSON レスポンス内の env フィールドが HTML エスケープされていない。",
        isCorrect: false,
      },
      {
        id: "missing_rate_limit",
        cwe: "CWE-770",
        label: "レート制限未実装: writeAuditLog の非同期実行によるメモリ枯渇",
        description: "監査ログ書き込みを await しているためイベントループが停止する。",
        isCorrect: false,
      },
    ],
  },

  // #041: CORS wildcard + credentials: true
  {
    id: "041",
    auditNumber: "Daily Audit #041",
    dateLabel: "2026-12-09",
    prNumber: "#1419",
    prTitle: "fix(cors): resolve cross-origin cookie issue for partner portal",
    author: "m-takahashi",
    sourceBranch: "fix/cors-credentials",
    targetBranch: "main",
    filePath: "src/middleware/cors.ts",
    hunkHeader: "@@ -1,4 +1,17 @@ export function applyCorsHeaders(req, res)",
    additions: 14,
    deletions: 1,
    description:
      "別サブドメインで稼働するパートナーポータルからCookie付きで認証APIを呼び出せるように、CORSレスポンスヘッダを共通ミドルウェアへ設定しました。",
    vulnerableLineNumber: 11,
    points: 100,
    cweCode: "CWE-942",
    cweShort: "Permissive CORS",
    cweTitle: "Permissive Cross-domain Policy with Untrusted Domains (CORS Misconfiguration)",
    explanation:
      "11行目で `Access-Control-Allow-Origin` にリクエスト元 `origin` を無検証でそのまま反射（または `*` 許可）しつつ、12行目で `Access-Control-Allow-Credentials: true` を併用しています。これにより攻撃者が用意した任意の悪意あるサイトから、ログイン済みユーザーのCookie付きで社内APIを呼び出し、レスポンス（機密データ）を丸ごと読み取られてしまいます。",
    safeReplacementCode: `// 安全な実装: 厳格なオリジンホワイトリスト照合（完全一致）
const ALLOWED_ORIGINS = new Set([
  "https://app.acmecorp.jp",
  "https://partner.acmecorp.jp",
]);
if (origin && ALLOWED_ORIGINS.has(origin)) {
  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Access-Control-Allow-Credentials", "true");
  res.headers.set("Vary", "Origin");
}`,
    cursorRuleTitle: "Strict CORS Origin Allowlist (No Wildcard / Blind Reflection with Credentials)",
    cursorRuleStack: "Next.js Middleware / Express / API Gateway",
    cursorRuleMarkdown: `## Security Rule: CWE-942 (Strict CORS Configuration)
- NEVER combine \`Access-Control-Allow-Credentials: true\` with \`Access-Control-Allow-Origin: *\` or blind reflection of the incoming \`Origin\` header.
- ALWAYS validate \`req.headers.get("origin")\` via exact membership check against an explicit \`Set\` of trusted origins (never regex prefix/substring matching like \`.includes("acmecorp")\`).
- Always emit \`Vary: Origin\` when returning dynamic allowlisted origins.`,
    shareText: `SecVerify Daily PR Audit #041 (CWE-942: 危険なCORS設定) を完了。\nOrigin の無検証反射 × Allow-Credentials: true の併用を見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #CORS #CWE942`,
    diffLines: [
      { lineNumber: 1, oldLineNumber: 1, type: "context", content: `import { NextRequest, NextResponse } from "next/server";` },
      { lineNumber: 2, oldLineNumber: 2, type: "context", content: `` },
      { lineNumber: 3, type: "add", content: `const ALLOWED_METHODS = "GET, POST, PUT, DELETE, OPTIONS";` },
      { lineNumber: 4, type: "add", content: `const ALLOWED_HEADERS = "Content-Type, Authorization, X-Request-Id";` },
      { lineNumber: 5, type: "add", content: `` },
      { lineNumber: 6, type: "add", content: `export function applyCorsHeaders(req: NextRequest, res: NextResponse) {` },
      { lineNumber: 7, type: "add", content: `  const origin = req.headers.get("origin") ?? "*";` },
      { lineNumber: 8, type: "add", content: `  res.headers.set("Access-Control-Allow-Methods", ALLOWED_METHODS);` },
      { lineNumber: 9, type: "add", content: `  res.headers.set("Access-Control-Allow-Headers", ALLOWED_HEADERS);` },
      { lineNumber: 10, type: "add", content: `  res.headers.set("Access-Control-Max-Age", "86400");` },
      {
        lineNumber: 11,
        type: "add",
        isVulnerable: true,
        content: `  res.headers.set("Access-Control-Allow-Origin", origin || "*");`,
      },
      { lineNumber: 12, type: "add", content: `  res.headers.set("Access-Control-Allow-Credentials", "true");` },
      { lineNumber: 13, type: "add", content: `  return res;` },
      { lineNumber: 14, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "cors_wildcard_creds",
        cwe: "CWE-942",
        label: "CORS設定不備: 任意のOrigin反射 / '*' 許可と Allow-Credentials: true の危険な併用",
        description:
          "外部の悪意あるサイトから認証Cookie付きでAPIを呼び出し、レスポンスの機密データをクロスオリジンで窃取可能になる。",
        isCorrect: true,
      },
      {
        id: "cors_max_age",
        cwe: "CWE-613",
        label: "プリフライトキャッシュ過大: Max-Age 86400秒はセッション有効期限を超過",
        description: "OPTIONS プリフライト結果を1日キャッシュするとセッションが自動延長される。",
        isCorrect: false,
      },
      {
        id: "cors_delete_method",
        cwe: "CWE-749",
        label: "危険なHTTPメソッド許可: DELETE メソッドをCORSで許可してはいけない",
        description: "REST APIでDELETEメソッドを許可すると認証なしでデータが削除される。",
        isCorrect: false,
      },
      {
        id: "cors_missing_csp",
        cwe: "CWE-1021",
        label: "クリックジャッキング: X-Frame-Options ヘッダが同関数内に含まれていない",
        description: "CORS専用ヘルパー関数内で iframe 制限ヘッダを設定していない。",
        isCorrect: false,
      },
    ],
  },

  // #040: NEXT_PUBLIC_STRIPE_SECRET_KEY client leak
  {
    id: "040",
    auditNumber: "Daily Audit #040",
    dateLabel: "2026-12-08",
    prNumber: "#1405",
    prTitle: "feat(billing): initialize Stripe client for instant invoice preview",
    author: "y-suzuki",
    sourceBranch: "feat/stripe-preview",
    targetBranch: "main",
    filePath: "src/components/billing/InvoicePreviewButton.tsx",
    hunkHeader: "@@ -1,3 +1,16 @@ 'use client';",
    additions: 15,
    deletions: 0,
    description:
      "課金画面から次回請求のプレビュー金額をリアルタイム取得するため、Stripeクライアント初期化処理をボタンコンポーネントに追加しました。",
    vulnerableLineNumber: 9,
    points: 100,
    cweCode: "CWE-798",
    cweShort: "Client Secret Leak",
    cweTitle: "Use of Hard-coded / Client-Exposed Credentials (NEXT_PUBLIC_ Secret Key)",
    explanation:
      "9行目で `'use client'` コンポーネント内から `process.env.NEXT_PUBLIC_STRIPE_SECRET_KEY` を参照しています。Next.jsでは `NEXT_PUBLIC_` 付きの環境変数がクライアントJSバンドルへ平文展開されるため、誰でもStripeの本番シークレットキー（`sk_live_...`）を抜き取り、全顧客への返金・不正課金・顧客データ取得が可能になります。",
    safeReplacementCode: `// 安全な実装: クライアントからは自社APIルートのみを呼び出し、
// Stripe Secret Key (STRIPE_SECRET_KEY) はサーバー側でのみ使用する
const res = await fetch("/api/billing/upcoming-invoice", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ subscriptionId }),
});`,
    cursorRuleTitle: "Ban NEXT_PUBLIC_ Payment & Cloud Secret Keys",
    cursorRuleStack: "Next.js / Stripe / React Client Components",
    cursorRuleMarkdown: `## Security Rule: CWE-798 (Payment & Cloud Secret Isolation)
- NEVER expose Stripe secret keys (\`sk_live_*\`, \`sk_test_*\`), OpenAI keys, or cloud credentials via \`NEXT_PUBLIC_*\` environment variables or \`"use client"\` files.
- Only publishable keys (\`pk_live_*\`) may exist in browser code; all secret-key SDK calls MUST execute strictly inside server-side Route Handlers or Server Actions.`,
    shareText: `SecVerify Daily PR Audit #040 (CWE-798: 秘密鍵のフロント露出) を完了。\nNEXT_PUBLIC_STRIPE_SECRET_KEY のクライアント露出を見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #NextJS #CWE798`,
    diffLines: [
      { lineNumber: 1, type: "add", content: `"use client";` },
      { lineNumber: 2, type: "add", content: `` },
      { lineNumber: 3, type: "add", content: `import { useState } from "react";` },
      { lineNumber: 4, type: "add", content: `import Stripe from "stripe";` },
      { lineNumber: 5, type: "add", content: `` },
      { lineNumber: 6, type: "add", content: `export function InvoicePreviewButton({ customerId }: { customerId: string }) {` },
      { lineNumber: 7, type: "add", content: `  const [amount, setAmount] = useState<number | null>(null);` },
      { lineNumber: 8, type: "add", content: `  const handlePreview = async () => {` },
      {
        lineNumber: 9,
        type: "add",
        isVulnerable: true,
        content: `    const stripe = new Stripe(process.env.NEXT_PUBLIC_STRIPE_SECRET_KEY!);`,
      },
      { lineNumber: 10, type: "add", content: `    const upcoming = await stripe.invoices.retrieveUpcoming({ customer: customerId });` },
      { lineNumber: 11, type: "add", content: `    setAmount(upcoming.amount_due);` },
      { lineNumber: 12, type: "add", content: `  };` },
      { lineNumber: 13, type: "add", content: `  return (` },
      { lineNumber: 14, type: "add", content: `    <button onClick={handlePreview}>{amount ? \`次回請求: ¥\${amount}\` : "次回請求を確認"}</button>` },
      { lineNumber: 15, type: "add", content: `  );` },
      { lineNumber: 16, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "next_public_secret",
        cwe: "CWE-798",
        label: "秘密鍵のブラウザ露出: NEXT_PUBLIC_STRIPE_SECRET_KEY をクライアントコードで使用",
        description:
          "Next.jsのビルド時にStripeシークレットキーが公開JSに埋め込まれ、攻撃者が決済アカウント全権限を奪取できる。",
        isCorrect: true,
      },
      {
        id: "non_null_assertion",
        cwe: "CWE-476",
        label: "Null参照エラー: TypeScriptの非Nullアサーション(!)によるクラッシュ",
        description: "環境変数が未設定の場合にブラウザ画面が例外で止まるのが最大のセキュリティリスク。",
        isCorrect: false,
      },
      {
        id: "missing_try_catch",
        cwe: "CWE-755",
        label: "例外未捕捉: handlePreview 内に try/catch がないことによる情報漏洩",
        description: "ネットワークエラー時にコンソールへスタックトレースが出力される。",
        isCorrect: false,
      },
      {
        id: "missing_currency_format",
        cwe: "CWE-20",
        label: "表示フォーマット不備: 通貨単位のローカライズ不足",
        description: "toLocaleString() を使わずに金額を表示しているため誤課金が発生する。",
        isCorrect: false,
      },
    ],
  },

  // #039: Math.random() for password reset token
  {
    id: "039",
    auditNumber: "Daily Audit #039",
    dateLabel: "2026-12-07",
    prNumber: "#1392",
    prTitle: "feat(auth): generate 16-char password reset token without extra deps",
    author: "r-watanabe",
    sourceBranch: "feat/password-reset-token",
    targetBranch: "main",
    filePath: "src/lib/auth/resetToken.ts",
    hunkHeader: "@@ -1,2 +1,17 @@ export async function createPasswordResetToken(userId)",
    additions: 16,
    deletions: 0,
    description:
      "外部ライブラリへの依存を減らすため、標準JSのみで16文字のパスワードリセット用トークンを生成し有効期限15分でDBへ保存する関数を追加しました。",
    vulnerableLineNumber: 12,
    points: 100,
    cweCode: "CWE-338",
    cweShort: "Weak PRNG",
    cweTitle: "Use of Cryptographically Weak Pseudo-Random Number Generator (PRNG)",
    explanation:
      "12行目でパスワードリセット用トークンの生成に `Math.random()` を使用しています。V8エンジンの `Math.random()`（xorshift128+）は暗号論的に安全ではなく、出力を数回観測するだけで内部状態を復元し、他ユーザーのパスワードリセットトークンを予測・アカウント乗っ取りが可能になります。",
    safeReplacementCode: `// 安全な実装: Node.js 標準の暗号論的乱数生成器 (CSPRNG) を使用
import { randomBytes, createHash } from "node:crypto";

export function generateSecureResetToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url"); // 256-bit entropy
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  return { rawToken, tokenHash };
}`,
    cursorRuleTitle: "CSPRNG Only for Security Tokens (Ban Math.random())",
    cursorRuleStack: "Node.js / TypeScript / Web Crypto",
    cursorRuleMarkdown: `## Security Rule: CWE-338 (Cryptographically Secure Randomness)
- NEVER use \`Math.random()\`, timestamps, or predictable sequences to generate password reset tokens, session IDs, API keys, OTPs, or CSRF tokens.
- ALWAYS use \`crypto.randomBytes(32)\` (Node.js) or \`crypto.getRandomValues()\` (Web Crypto) providing at least 128–256 bits of entropy, and store only the SHA-256 hash of reset tokens in the database.`,
    shareText: `SecVerify Daily PR Audit #039 (CWE-338: 予測可能な乱数トークン) を完了。\nMath.random() によるパスワードリセットトークン生成を見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #Cryptography #CWE338`,
    diffLines: [
      { lineNumber: 1, type: "add", content: `import { db } from "@/lib/db/prisma";` },
      { lineNumber: 2, type: "add", content: `` },
      { lineNumber: 3, type: "add", content: `const CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";` },
      { lineNumber: 4, type: "add", content: `const TOKEN_TTL_MS = 15 * 60 * 1000;` },
      { lineNumber: 5, type: "add", content: `` },
      { lineNumber: 6, type: "add", content: `export async function createPasswordResetToken(userId: string) {` },
      { lineNumber: 7, type: "add", content: `  let token = "";` },
      { lineNumber: 8, type: "add", content: `  for (let i = 0; i < 16; i++) {` },
      { lineNumber: 9, type: "add", content: `    // 62^16 通りなので衝突しないと想定` },
      { lineNumber: 10, type: "add", content: `    const idx = Math.floor(` },
      { lineNumber: 11, type: "add", content: `      // Generate random index` },
      {
        lineNumber: 12,
        type: "add",
        isVulnerable: true,
        content: `      Math.random() * CHARSET.length` },
      { lineNumber: 13, type: "add", content: `    );` },
      { lineNumber: 14, type: "add", content: `    token += CHARSET[idx];` },
      { lineNumber: 15, type: "add", content: `  }` },
      { lineNumber: 16, type: "add", content: `  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);` },
      { lineNumber: 17, type: "add", content: `  return db.passwordReset.create({ data: { userId, token, expiresAt } });` },
      { lineNumber: 18, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "weak_prng_math_random",
        cwe: "CWE-338",
        label: "弱い乱数生成器: 認証トークンに暗号論的安全でない Math.random() を使用",
        description:
          "Math.random() は内部状態が予測可能であり、他人のパスワードリセットトークンを推測してアカウント乗っ取りが可能。",
        isCorrect: true,
      },
      {
        id: "short_ttl",
        cwe: "CWE-613",
        label: "有効期限設定不備: 15分は長すぎるため即座にブルートフォースされる",
        description: "有効期限は30秒以内に設定しないと認証リセットの安全性が保てない。",
        isCorrect: false,
      },
      {
        id: "charset_missing_symbols",
        cwe: "CWE-521",
        label: "文字種不足: 記号（!@#）が含まれていないためパスワード強度要件違反",
        description: "URLトークンに記号を含めないとランダム性がゼロになる。",
        isCorrect: false,
      },
      {
        id: "string_concat_perf",
        cwe: "CWE-400",
        label: "DoSリスク: forループ内の文字列連結によるCPU枯渇",
        description: "16回の文字列連結がサーバーのCPU使用率を100%にする。",
        isCorrect: false,
      },
    ],
  },

  // #038: Path Traversal in File Download API
  {
    id: "038",
    auditNumber: "Daily Audit #038",
    dateLabel: "2026-12-06",
    prNumber: "#1378",
    prTitle: "feat(reports): add PDF export download route by report filename",
    author: "h-kobayashi",
    sourceBranch: "feat/pdf-download",
    targetBranch: "main",
    filePath: "src/app/api/reports/download/route.ts",
    hunkHeader: "@@ -1,3 +1,18 @@ export async function GET(req: NextRequest)",
    additions: 17,
    deletions: 0,
    description:
      "ユーザーが生成済み月次レポートPDFをダウンロードできるよう、クエリパラメータ file から /var/app/reports 配下のファイルを読み込んで返却するAPIを追加しました。",
    vulnerableLineNumber: 13,
    points: 100,
    cweCode: "CWE-22",
    cweShort: "Path Traversal",
    cweTitle: "Improper Limitation of a Pathname to a Restricted Directory (Path Traversal)",
    explanation:
      "13行目で `path.join(REPORTS_DIR, file)` にクエリパラメータ `file` を直接渡しています。`file=../../.env` や `../../../../etc/passwd` のような上位ディレクトリ参照（`..`）を含む入力を渡されると、`REPORTS_DIR` の外にある環境変数ファイルや秘密鍵をサーバーからそのままダウンロードできてしまいます。",
    safeReplacementCode: `// 安全な実装: basename抽出 + path.resolve後のプレフィックス厳格検証
const safeName = path.basename(file);
if (!/^[a-zA-Z0-9_-]+\\.pdf$/.test(safeName)) {
  return NextResponse.json({ error: "INVALID_FILENAME" }, { status: 400 });
}
const resolved = path.resolve(REPORTS_DIR, safeName);
if (!resolved.startsWith(path.resolve(REPORTS_DIR) + path.sep)) {
  return NextResponse.json({ error: "FORBIDDEN_PATH" }, { status: 403 });
}`,
    cursorRuleTitle: "Path Traversal Prevention on File System Reads",
    cursorRuleStack: "Node.js fs / Next.js Route Handlers",
    cursorRuleMarkdown: `## Security Rule: CWE-22 (Path Traversal Prevention)
- NEVER pass user-controlled strings directly into \`path.join\`, \`path.resolve\`, or \`fs.readFile\`.
- ALWAYS normalize with \`path.basename\`, enforce a strict allowlist regex (e.g., \`/^[a-zA-Z0-9_-]+\\.pdf$/\`), and verify that \`path.resolve(baseDir, name).startsWith(path.resolve(baseDir) + path.sep)\` before accessing disk.`,
    shareText: `SecVerify Daily PR Audit #038 (CWE-22: パストラバーサル) を完了。\npath.join(REPORTS_DIR, file) による ../../.env 読み取り経路を見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #PathTraversal #CWE22`,
    diffLines: [
      { lineNumber: 1, type: "add", content: `import fs from "node:fs/promises";` },
      { lineNumber: 2, type: "add", content: `import path from "node:path";` },
      { lineNumber: 3, type: "add", content: `import { NextRequest, NextResponse } from "next/server";` },
      { lineNumber: 4, type: "add", content: `import { getServerSession } from "@/lib/auth/session";` },
      { lineNumber: 5, type: "add", content: `` },
      { lineNumber: 6, type: "add", content: `const REPORTS_DIR = "/var/app/reports";` },
      { lineNumber: 7, type: "add", content: `` },
      { lineNumber: 8, type: "add", content: `export async function GET(req: NextRequest) {` },
      { lineNumber: 9, type: "add", content: `  const session = await getServerSession();` },
      { lineNumber: 10, type: "add", content: `  if (!session) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });` },
      { lineNumber: 11, type: "add", content: `  const file = req.nextUrl.searchParams.get("file");` },
      { lineNumber: 12, type: "add", content: `  if (!file) return NextResponse.json({ error: "MISSING_FILE" }, { status: 400 });` },
      {
        lineNumber: 13,
        type: "add",
        isVulnerable: true,
        content: `  const targetPath = path.join(REPORTS_DIR, file);`,
      },
      { lineNumber: 14, type: "add", content: `  const data = await fs.readFile(targetPath);` },
      { lineNumber: 15, type: "add", content: `  return new NextResponse(data, {` },
      { lineNumber: 16, type: "add", content: `    headers: { "Content-Type": "application/pdf", "Content-Disposition": \`attachment; filename="\${file}"\` },` },
      { lineNumber: 17, type: "add", content: `  });` },
      { lineNumber: 18, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "path_traversal",
        cwe: "CWE-22",
        label: "パストラバーサル: path.join への未検証ファイル名結合により ../../.env 等が読み取り可能",
        description:
          "../ を含むファイル名で想定ディレクトリ外へ脱出し、サーバー上の .env や秘密鍵・設定ファイルを取得できる。",
        isCorrect: true,
      },
      {
        id: "sync_io",
        cwe: "CWE-400",
        label: "同期I/Oによるブロッキング: fs.readFile がメインスレッドを凍結させる",
        description: "node:fs/promises の非同期 readFile を使うと必ずサーバーがクラッシュする。",
        isCorrect: false,
      },
      {
        id: "missing_gzip",
        cwe: "CWE-770",
        label: "帯域枯渇: PDFレスポンスに gzip 圧縮が設定されていない",
        description: "圧縮ヘッダがないため攻撃者が1リクエストで回線を飽和できる。",
        isCorrect: false,
      },
      {
        id: "hardcoded_dir",
        cwe: "CWE-547",
        label: "ハードコードされたパス: REPORTS_DIR を定数定義していること自体が脆弱性",
        description: "ベースディレクトリパスを定数にすると必ず外部から書き換えられる。",
        isCorrect: false,
      },
    ],
  },
];


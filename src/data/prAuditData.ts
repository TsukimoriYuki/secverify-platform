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
        id: "csrf_get",
        cwe: "CWE-352",
        label: "CSRF: Cookie セッションで認証しているのに CSRF トークンを検証していない",
        description:
          "セッション Cookie で認証する API なので、外部サイトから GET を送られると署名シークレットが書き出されてしまう。",
        isCorrect: false,
        whyWrong:
          "GET は状態を変更しない読み取りで、外部サイトから発行させても応答は同一オリジンポリシーにより攻撃者には読めません。CSRF が問題になるのは状態を変更する操作です。この PR の核心は、env がそのまま SQL 文字列に埋め込まれている点です。",
      },
      {
        id: "reflected_env",
        cwe: "CWE-79",
        label: "反射型XSS: クエリパラメータ env をエスケープせずレスポンスに含めている",
        description:
          "利用者が送った env をそのまま返しているため、スクリプトを埋め込まれる。",
        isCorrect: false,
        whyWrong:
          "NextResponse.json は Content-Type: application/json で返すため、ブラウザは応答を HTML として描画しません。入力をそのまま返すのは好ましくありませんが、ここでは XSS の成立条件を満たしません。",
      },
      {
        id: "audit_log_leak",
        cwe: "CWE-532",
        label: "ログへの機密情報出力: 監査ログに検索条件を記録している",
        description:
          "writeAuditLog に orgId と env を渡しているため、ログから秘密情報が漏れる。",
        isCorrect: false,
        whyWrong:
          "記録しているのは操作者・操作種別・組織ID・環境名で、署名シークレットそのものは含まれません。誰がいつエクスポートしたかの記録は、監査ログとしてむしろ推奨される内容です。",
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
      "別ドメインで稼働するパートナーポータルから Cookie 付きで認証APIを呼び出せるように、CORSレスポンスヘッダを共通ミドルウェアへ設定しました（セッション Cookie は SameSite=None; Secure に変更済み）。",
    vulnerableLineNumber: 11,
    acceptedLines: [7, 11, 12],
    points: 100,
    cweCode: "CWE-942",
    cweShort: "Permissive CORS",
    cweTitle: "Permissive Cross-domain Policy with Untrusted Domains (CORS Misconfiguration)",
    explanation:
      "7行目で受け取った Origin ヘッダを、11行目で検証せずに `Access-Control-Allow-Origin` へそのまま反射し、12行目で `Access-Control-Allow-Credentials: true` を返しています。これでは攻撃者のサイトの Origin も許可されるため、ログイン中の利用者が攻撃者のページを開くだけで、そのページから Cookie 付きで API を呼ばれ、応答（機密データ）を読み取られます。なお `Allow-Origin: *` と `Allow-Credentials: true` の組み合わせはブラウザが拒否するので、危険の本体は「Origin の無検証反射」です。また攻撃者のサイトは別サイト扱いのため、Cookie が送られるのはセッション Cookie が `SameSite=None` の場合です。この PR はまさにその設定に変更しているため、実際に悪用できます。",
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
- NEVER reflect the incoming \`Origin\` header into \`Access-Control-Allow-Origin\` without an exact allowlist check, especially together with \`Access-Control-Allow-Credentials: true\` (browsers already reject \`*\` + credentials; blind reflection is the real hole).
- Treat \`SameSite=None\` session cookies as a precondition for cross-site credentialed requests; prefer \`SameSite=Lax\` unless a cross-site partner truly needs cookies.
- ALWAYS validate \`req.headers.get("origin")\` via exact membership check against an explicit \`Set\` of trusted origins (never regex prefix/substring matching like \`.includes("acmecorp")\`).
- Always emit \`Vary: Origin\` when returning dynamic allowlisted origins.`,
    shareText: `SecVerify Daily PR Audit #041 (CWE-942: 危険なCORS設定) を完了。\nCORS設定に潜む穴を見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #CORS #CWE942`,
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
        id: "cors_reflect_creds",
        cwe: "CWE-942",
        label: "CORS設定不備: リクエストの Origin を無検証で反射し、Allow-Credentials: true と併用している",
        description:
          "攻撃者のサイトの Origin もそのまま許可されるため、ログイン中の利用者のブラウザ経由で、Cookie 付きの API 応答を攻撃者のページが読み取れる。",
        isCorrect: true,
      },
      {
        id: "cors_wildcard_creds",
        cwe: "CWE-942",
        label: "CORS設定不備: Allow-Origin: * と Allow-Credentials: true の併用で全サイトに Cookie 付きアクセスを許している",
        description:
          "Origin が無いときの既定値が * なので、どのサイトからでも Cookie 付きで API を読める。",
        isCorrect: false,
        whyWrong:
          "ブラウザは Allow-Origin: * と Allow-Credentials: true の組み合わせを拒否するため、* のままなら Cookie 付きの応答は読めません。危険なのは、Origin ヘッダの値をそのまま反射して、攻撃者のサイトを名指しで許可してしまう点です。",
      },
      {
        id: "cors_max_age",
        cwe: "CWE-613",
        label: "プリフライトキャッシュ過大: Max-Age 86400 秒が長すぎる",
        description:
          "許可設定が1日キャッシュされるため、設定を直しても反映されず攻撃できる期間が延びる。",
        isCorrect: false,
        whyWrong:
          "Max-Age はプリフライト（OPTIONS）結果のキャッシュ時間で、ブラウザ側の上限（Chromium は2時間）で切り詰められます。認可やセッションの有効期限とは無関係で、それ単体では脆弱性になりません。",
      },
      {
        id: "cors_delete_method",
        cwe: "CWE-749",
        label: "危険なメソッドの許可: Allow-Methods に DELETE を含めている",
        description:
          "DELETE を CORS で許可すると、外部サイトからデータを削除されうる。",
        isCorrect: false,
        whyWrong:
          "Allow-Methods は「どのオリジンに許可するか」と組み合わさって初めて意味を持ちます。許可するオリジンを信頼できるものに絞れていれば、DELETE を含めても問題ありません。根本原因は Origin の無検証反射です。",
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
      "9行目で `'use client'` コンポーネント内から `process.env.NEXT_PUBLIC_STRIPE_SECRET_KEY` を参照しています。Next.js は `NEXT_PUBLIC_` 付きの環境変数をビルド時にクライアントJSへ文字列として埋め込むため、サイトを開いた誰もが Stripe の本番シークレットキー（`sk_live_...`）を取り出せます。このキーがあれば、顧客情報の取得・返金・請求の作成など Stripe アカウントのほぼ全操作が可能です。請求プレビュー（`invoices.createPreview`）のようなシークレットキーが必要な処理は、必ずサーバー側の Route Handler か Server Action で実行し、ログイン中の利用者が自分の customer に対してだけ呼べるよう認可します。露出したキーは即時に失効・ローテーションします。",
    safeReplacementCode: `// 安全な実装: クライアントからは自社APIルートのみを呼び出し、
// Stripe Secret Key (STRIPE_SECRET_KEY) はサーバー側でのみ使用する
const res = await fetch("/api/billing/invoice-preview", { method: "POST" });
const { amountDue } = await res.json();

// src/app/api/billing/invoice-preview/route.ts（サーバー側）
// const session = await auth();
// const customerId = await getStripeCustomerId(session.user.id); // 自分の customer のみ
// const preview = await stripe.invoices.createPreview({ customer: customerId });
// return NextResponse.json({ amountDue: preview.amount_due });`,
    cursorRuleTitle: "Ban NEXT_PUBLIC_ Payment & Cloud Secret Keys",
    cursorRuleStack: "Next.js / Stripe / React Client Components",
    cursorRuleMarkdown: `## Security Rule: CWE-798 (Payment & Cloud Secret Isolation)
- NEVER expose Stripe secret keys (\`sk_live_*\`, \`sk_test_*\`), OpenAI keys, or cloud credentials via \`NEXT_PUBLIC_*\` environment variables or \`"use client"\` files.
- Only publishable keys (\`pk_live_*\`) may exist in browser code; all secret-key SDK calls (e.g., \`stripe.invoices.createPreview\`) MUST execute strictly inside server-side Route Handlers or Server Actions, scoped to the signed-in user's own customer.
- Prefer restricted keys (\`rk_live_*\`) with minimal permissions on the server, and revoke/rotate any key that was ever bundled for the client.`,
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
      { lineNumber: 10, type: "add", content: `    const preview = await stripe.invoices.createPreview({ customer: customerId });` },
      { lineNumber: 11, type: "add", content: `    setAmount(preview.amount_due);` },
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
        id: "customer_idor",
        cwe: "CWE-639",
        label: "IDOR: customerId を props から受け取るため、他人の customerId で請求額を見られる",
        description:
          "画面から customerId を差し替えれば、別の顧客の次回請求額を取得できてしまう。",
        isCorrect: false,
        whyWrong:
          "他人の customerId を指定できる点は確かに懸念ですが、それはサーバー側 API を作るときに認可で防ぐ話です。この PR ではそもそも全権限のシークレットキーがブラウザに配られており、攻撃者は customerId に関係なく Stripe アカウント全体を操作できます。最優先で差し戻すべきは 9 行目です。",
      },
      {
        id: "non_null_assertion",
        cwe: "CWE-209",
        label: "エラー経由の情報漏えい: 非Nullアサーション(!)で、環境変数が未設定のとき例外にキー名が出る",
        description:
          "環境変数が無いと Stripe の初期化で例外になり、エラーメッセージから設定内容が推測される。",
        isCorrect: false,
        whyWrong:
          "例外で見えるのは変数名程度で、秘密の値は漏れません。問題は変数の中身そのものが、ビルド時に公開JSへ埋め込まれることです。",
      },
      {
        id: "unverified_amount",
        cwe: "CWE-345",
        label: "応答の改ざん: Stripe からの金額を検証せずに画面へ表示している",
        description:
          "通信を書き換えられると、誤った請求額が表示されてしまう。",
        isCorrect: false,
        whyWrong:
          "表示用の値は、利用者が自分の画面を書き換えられるだけで、他人への被害や実際の課金額の変化は起きません。実際の請求額は Stripe 側で決まります。",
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
    acceptedLines: [10, 11, 12, 13],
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
        id: "token_too_short",
        cwe: "CWE-330",
        label: "エントロピー不足: 16文字では短すぎて総当たりされる",
        description:
          "トークンが16文字しかないため、短時間に総当たりで当てられてしまう。",
        isCorrect: false,
        whyWrong:
          "62種類の文字が16文字なら約 2^95 通りあり、本当にランダムなら総当たりは現実的ではありません。問題は長さではなく、Math.random() の出力が観測から予測できることです。",
      },
      {
        id: "ttl_too_long",
        cwe: "CWE-613",
        label: "有効期限の設定不備: 15分は長すぎる",
        description:
          "15分あれば攻撃者がトークンを推測するのに十分な時間になってしまう。",
        isCorrect: false,
        whyWrong:
          "パスワードリセットの有効期限は15〜60分程度が一般的で、15分は妥当です。そもそも予測できるトークンは期限がいくら短くても、発行直後に悪用されます。",
      },
      {
        id: "modulo_bias",
        cwe: "CWE-1241",
        label: "偏りのある乱数: Math.floor による丸めで特定の文字が出やすい",
        description:
          "Math.floor(Math.random() * 62) は文字ごとの出現確率に偏りが生じる。",
        isCorrect: false,
        whyWrong:
          "この式で生じる偏りは無視できるほど小さく、仮に偏りをなくしても、Math.random() 自体が暗号用途向けではなく予測可能であるという問題は残ります。",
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
        id: "header_injection",
        cwe: "CWE-113",
        label: "ヘッダインジェクション: Content-Disposition に file をそのまま埋め込んでいる",
        description:
          "file に改行を含めると、任意のレスポンスヘッダを差し込まれる。",
        isCorrect: false,
        whyWrong:
          "改行を含む値は Headers API が例外にするため、ヘッダの分割は成立しません（ファイル名のエスケープ自体は行うべきです）。致命的なのは13行目で、../ によってレポート置き場の外にある任意のファイルを読めることです。",
      },
      {
        id: "memory_exhaustion",
        cwe: "CWE-400",
        label: "リソース枯渇: fs.readFile でファイル全体をメモリに読み込んでいる",
        description:
          "巨大なファイルを指定されるとメモリを使い果たしてサーバーが落ちる。",
        isCorrect: false,
        whyWrong:
          "大きなファイルにはストリームの方が望ましいものの、これは性能上の改善点です。仮に巨大ファイルを読ませられるとしたら、それは13行目のパストラバーサルで任意のファイルを指定できるからです。",
      },
      {
        id: "stack_trace",
        cwe: "CWE-209",
        label: "エラー経由の情報漏えい: ファイルが無いとき例外のまま 500 になりパスが漏れる",
        description:
          "存在しないファイル名を渡すと、エラーにサーバー内部のパスが含まれて返る。",
        isCorrect: false,
        whyWrong:
          "Next.js の本番環境では Route Handler の未処理例外は汎用の 500 になり、スタックトレースやパスは利用者に返りません。",
      },
    ],
  },
];


import { PrAuditCase } from "@/types/platform";

export const PR_AUDIT_CASES: PrAuditCase[] = [
  // #047: Race condition / TOCTOU in coupon redemption
  {
    id: "047",
    auditNumber: "Daily Audit #047",
    dateLabel: "2026-12-15",
    prNumber: "#1467",
    prTitle: "feat(checkout): allow one-use launch coupon on course purchase",
    author: "r-hirano",
    sourceBranch: "feat/launch-coupon",
    targetBranch: "main",
    filePath: "src/app/api/checkout/coupon/route.ts",
    hunkHeader: "@@ -0,0 +1,29 @@ export async function POST(req: NextRequest)",
    additions: 29,
    deletions: 0,
    description:
      "ローンチ記念の1人1回限定クーポン（maxUses 付き）を受講購入に適用する API を追加しました。使用前に利用回数をチェックし、適用後にカウンタを増やす実装です。残高引き落とし系の他のルートでも同じ書き方を使う想定です。",
    vulnerableLineNumber: 21,
    acceptedLines: [10, 15, 19, 21],
    points: 100,
    cweCode: "CWE-367",
    cweShort: "TOCTOU Race Condition",
    cweTitle: "Time-of-check Time-of-use Race Condition (CWE-362 / CWE-367)",
    explanation:
      "10行目（現在値の読み取り）→ 15行目（`usedCount < maxUses` の判定）→ 19〜22行目（`usedCount: coupon.usedCount + 1` の書込み）が1つのアトミックな操作になっておらず、トランザクションもロックも一意制約もありません。Node.js の Route Handler は単一プロセスでも非同期に多数のリクエストを同時に処理するため、同じユーザー（または同じクーポンを共有した複数ユーザー）が同時リクエストを送ると、複数の実行が 15 行目の判定で「まだ使える」と読み、それぞれ 21 行目で同じ現在値 + 1 を書き込みます。結果、`maxUses = 1` のクーポンが二重適用され、後勝ちで上書きされたカウンタは 1 のままです（last-write-lost）。残高引き落としなら overdraft、在庫控除なら売り越しと同じ構造です。21行目の「読んだ値を基に +1 して書き戻す」が read-modify-write であることが要点で、`increment` に替えるだけでも check と use の競合は残り、条件付き更新または直列化が必要です。",
    safeReplacementCode: `// 安全な実装: 条件付き更新（ガード付き updateMany）で check と use を1文に統合
// + (couponId, userId) の一意制約で「1人1回」をDBに強制させる

// schema.prisma
// model CouponUsage {
//   couponId String
//   userId   String
//   @@unique([couponId, userId])   // 二重適用は制約違反で落ちる
// }

const order = await db.$transaction(async (tx) => {
  // 1) 適用回数を「条件を満たす行だけ」インクリメント（アトミックな check-and-use）
  const decremented = await tx.coupon.updateMany({
    where: {
      id: coupon.id,
      usedCount: { lt: coupon.maxUses },
      startsAt: { lte: new Date() },
      expiresAt: { gt: new Date() },
    },
    data: { usedCount: { increment: 1 } },  // 読んだ値での再計算をしない
  });
  if (decremented.count !== 1) {
    throw new CouponExhaustedError();       // 0 行 = 既に使い切り / 期限外
  }

  // 2) 1人1回の担保は一意制約に任せる（先取は1件だけ成功）
  await tx.couponUsage.create({ data: { couponId: coupon.id, userId: session.user.id } });

  // 3) 金額反映も同じトランザクション内で、絶対値ではなく再計算した値を反映
  const item = await tx.orderItem.findFirst({ where: { id: orderId, ownerId: session.user.id } });
  if (!item) throw new OrderNotFoundError();
  await tx.orderItem.update({
    where: { id: item.id },
    data: { totalCents: Math.max(0, item.priceCents - coupon.amountOffCents) },
  });
});`,
    cursorRuleTitle: "Atomic Check-And-Use for Counters, Balances, Coupons",
    cursorRuleStack: "Next.js Route Handlers / Prisma / PostgreSQL",
    cursorRuleMarkdown: `## Security Rule: CWE-367 (Atomic Check-And-Use)
- NEVER implement \`read -> compare -> write back\` on a shared counter, balance, coupon usage, or inventory stock across separate queries; concurrent requests re-read the same value and double-spend.
- ALWAYS make the check part of the write: conditional update (\`updateMany\` with \`usedCount: { lt: max }\` + \`increment\`, or SQL \`UPDATE ... SET used = used + 1 WHERE used < max\` / \`SELECT ... FOR UPDATE\`) and treat \`count === 0\` as exhaustion.
- Enforce one-per-user with a UNIQUE constraint in the database (\`@@unique([couponId, userId])\`), not with an application-side existence check; wrap multi-statement flows in a single transaction and re-check \`count\`/\`rowCount\` before commit.
- Use the DB as the source of truth for money and stock (\`increment\`/\`decrement\`, never re-derived values), and make the endpoint idempotent with a client-supplied idempotency key.`,
    shareText: `SecVerify Daily PR Audit #047 (CWE-367: レースコンディション) を完了。\n「使えるか確認してから +1 する」だけのクーポン適用で、1人1回限りのクーポンが二重適用されることを見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #TOCTOU #CWE367`,
    diffLines: [
      { lineNumber: 1, type: "add", content: `import { NextRequest, NextResponse } from "next/server";` },
      { lineNumber: 2, type: "add", content: `import { auth } from "@/lib/auth/session";` },
      { lineNumber: 3, type: "add", content: `import { db } from "@/lib/db/prisma";` },
      { lineNumber: 4, type: "add", content: `` },
      { lineNumber: 5, type: "add", content: `export async function POST(req: NextRequest) {` },
      { lineNumber: 6, type: "add", content: `  const session = await auth();` },
      { lineNumber: 7, type: "add", content: `  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });` },
      { lineNumber: 8, type: "add", content: `  const { couponCode, orderId } = await req.json();` },
      { lineNumber: 9, type: "add", content: `` },
      { lineNumber: 10, type: "add", content: `  const coupon = await db.coupon.findUnique({ where: { code: String(couponCode ?? "") } });` },
      { lineNumber: 11, type: "add", content: `  if (!coupon) return NextResponse.json({ error: "NO_SUCH_COUPON" }, { status: 404 });` },
      { lineNumber: 12, type: "add", content: `` },
      { lineNumber: 13, type: "add", content: `  // 使用回数のチェック: ここを通ったら適用可能と判断` },
      { lineNumber: 14, type: "add", content: `  const order = await db.orderItem.findFirst({ where: { id: orderId, ownerId: session.user.id } });` },
      {
        lineNumber: 15,
        type: "add",
        isVulnerable: true,
        content: `  if (coupon.usedCount >= coupon.maxUses) {`,
      },
      { lineNumber: 16, type: "add", content: `    return NextResponse.json({ error: "COUPON_EXHAUSTED" }, { status: 409 });` },
      { lineNumber: 17, type: "add", content: `  }` },
      { lineNumber: 18, type: "add", content: `` },
      { lineNumber: 19, type: "add", content: `  await db.coupon.update({` },
      { lineNumber: 20, type: "add", content: `    where: { id: coupon.id },` },
      {
        lineNumber: 21,
        type: "add",
        isVulnerable: true,
        content: `    data: { usedCount: coupon.usedCount + 1 },`,
      },
      { lineNumber: 22, type: "add", content: `  });` },
      { lineNumber: 23, type: "add", content: `  await db.orderItem.update({` },
      { lineNumber: 24, type: "add", content: `    where: { id: order!.id },` },
      { lineNumber: 25, type: "add", content: `    data: { totalCents: order!.priceCents - coupon.amountOffCents },` },
      { lineNumber: 26, type: "add", content: `  });` },
      { lineNumber: 27, type: "add", content: `` },
      { lineNumber: 28, type: "add", content: `  return NextResponse.json({ ok: true, usedCount: coupon.usedCount + 1 });` },
      { lineNumber: 29, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "race_toctou",
        cwe: "CWE-367",
        label: "TOCTOU: 使用回数チェックと更新が分かれており、同時リクエストで usedCount が二重に読み込まれる",
        description:
          "複数の実行が同じ usedCount の値を同時に読み、それぞれ +1 を書き込むため、1人1回限りのクーポンが二重適用され、カウンタは上書きで 1 のままになる。",
        isCorrect: true,
      },
      {
        id: "float_amount",
        cwe: "CWE-682",
        label: "金額計算の誤差: totalCents や amountOffCents が整数でも、割引後の再計算で丸めが起きうる",
        description:
          "割引率を適用する経路では浮動小数演算になり、少額ずれた請求額が保存される。",
        isCorrect: false,
        whyWrong:
          "cents 単位整数で管理し、この diff の減算は整数演算なので丸め誤差は発生しません（税率適用ルートで改めて検証は必要です）。金額の正確性より先に、同じクーポンを何度も適用できる 15〜21 行目の構造を直さなければ金額自体が意味をなしません。",
      },
      {
        id: "coupon_idor",
        cwe: "CWE-639",
        label: "IDOR: orderId をリクエストボディで受け取り、他人の注文に割引を適用できる",
        description:
          "orderId を差し替えれば、他のユーザーの注文金額を割引額だけ書き換えられてしまう。",
        isCorrect: false,
        whyWrong:
          "他人のIDを差し替えられる懸念は正しい着眼点で、14 行目は `ownerId` スコープで防がれています。問題は自分の注文に対する適用回数ではなく、同一クーポンが1人1回・maxUses 回という上限が同時実行で破れる点です。",
      },
      {
        id: "missing_idempotency_log",
        cwe: "CWE-778",
        label: "監査ログ不足: 適用結果を couponUsage テーブルに記録せず、応答を返している",
        description:
          "誰がいつクーポンを使ったかが永続化されていないため、二重適用が起きたかどうか検証できない。",
        isCorrect: false,
        whyWrong:
          "記録が無いことは運用上の欠点で、couponUsage + 一意制約を足すべきですが、ログ追加自体は二重適用を止めません。記録ではなく「同時に2回通らない」仕組み（条件付き更新／一意制約／トランザクション）が必要で、それが 15〜21 行目です。",
      },
    ],
  },

  // #046: JWT signature not verified (jwt.decode instead of jwt.verify)
  {
    id: "046",
    auditNumber: "Daily Audit #046",
    dateLabel: "2026-12-14",
    prNumber: "#1458",
    prTitle: "refactor(auth): share bearer token parsing helper across API routes",
    author: "k-yamamura",
    sourceBranch: "refactor/bearer-helper",
    targetBranch: "main",
    filePath: "src/lib/auth/requireRole.ts",
    hunkHeader: "@@ -0,0 +1,27 @@ export async function requireRole(req: NextRequest, role)",
    additions: 27,
    deletions: 0,
    description:
      "Admin API 各ルートで重複していた Authorization ヘッダ解析を共通化し、`Bearer` トークンから user id と role を取り出して要求ロールを判定するヘルパーを追加しました。既存のログイン処理は HS256 で JWT を発行しています。",
    vulnerableLineNumber: 15,
    acceptedLines: [15],
    points: 100,
    cweCode: "CWE-347",
    cweShort: "JWT Signature Not Verified",
    cweTitle: "Improper Verification of Cryptographic Signature (JWT Signature Not Verified)",
    explanation:
      "15行目で `jwt.decode(token)` を使い、ペイロードを読むだけで署名を検証していません。`jwt.decode` は base64url を展開するだけの処理で、署名の正当性・有効期限・iss/aud を一切チェックしません。攻撃者は Authorization ヘッダに `{ alg: \"HS256\" }` + `{\"sub\":\"victim\",\"role\":\"admin\",\"exp\":4100000000}` + 適当な署名、あるいは `alg: \"none\"` のトークンを載せるだけで、17〜19行目のロール判定を通過し、管理者権限で全APIを呼べます（署名検証をしている前提でコードが書かれているため、秘密鍵も不要）。13行目の `startsWith(\"Bearer \")` や 20行目の `exp` 比較は、署名を検証して初めて意味を持つ検査です。",
    safeReplacementCode: `// 安全な実装: jose の jwtVerify で署名・期限・iss/aud・typ を検証し、失敗は 401
import { jwtVerify } from "jose";

// 起動時の fail-fast: 秘密鍵が未設定・短すぎるなら、検証が弱いまま動かさずに落とす
const rawSecret = process.env.JWT_SECRET;
if (!rawSecret || rawSecret.length < 32) {
  throw new Error("JWT_SECRET is not configured (32+ chars required)");
}
const SECRET = new TextEncoder().encode(rawSecret); // HS256 なら 256bit 以上

export async function verifyAccessToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, SECRET, {
      algorithms: ["HS256"],   // 許可アルゴリズムを固定（alg: none / RS->HS 混同を防止）
      issuer: "https://api.secverify.jp",
      audience: "secverify-web",
      typ: "JWT",              // protected header の typ も jwtVerify 側で検証する
      clockTolerance: 0,
      maxTokenAge: 60 * 60,
    });
    if (typeof payload.sub !== "string") return null;
    return payload as { sub: string };
  } catch {
    return null; // 署名不正・期限切れ・形式不正はすべて 401
  }
}

export async function requireRole(req: NextRequest, role: "admin" | "editor") {
  const session = await auth(); // Cookie セッションがあるならそれを一次情報にする
  if (session?.user) {
    // Cookie セッションでも、要求ロールを満たしているかを必ず検証する（満たさなければ 403）
    if (session.user.role !== role) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    return session.user;
  }

  const bearer = req.headers.get("authorization");
  const token = bearer?.startsWith("Bearer ") ? bearer.slice(7) : null;
  const payload = token ? await verifyAccessToken(token) : null;
  if (!payload) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  // ロールはトークン内の値を信じず、DB側の権限を参照する
  const user = await db.user.findUnique({ where: { id: payload.sub }, select: { role: true } });
  if (!user || user.role !== role) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  return user;
}`,
    cursorRuleTitle: "Always jwt.verify / jose jwtVerify, Never Bare decode()",
    cursorRuleStack: "Next.js Route Handlers / jsonwebtoken / jose",
    cursorRuleMarkdown: `## Security Rule: CWE-347 (JWT Signature Verification)
- NEVER authorize a request from \`jwt.decode()\`, base64 parsing, or manual string splitting. Only \`jwtVerify()\` (jose) / \`jwt.verify()\` (jsonwebtoken) with an explicit \`algorithms\` allowlist is an authentication decision.
- ALWAYS pin the algorithm (\`algorithms: ["HS256"]\` or RS256 via JWKS), reject \`alg: "none"\`, and validate \`iss\`, \`aud\`, \`exp\`, \`nbf\`, \`typ\`; treat every verification error as 401.
- Do not trust authorization claims from the token alone: re-read roles/permissions from the database at enforcement time, and keep the signing secret server-side (never bundled to the client).
- Migrate to asymmetric keys (RS256/ES256) with JWKS + kid rotation when multiple services verify tokens.`,
    shareText: `SecVerify Daily PR Audit #046 (CWE-347: JWT署名検証漏れ) を完了。\njwt.decode だけでロール判定している共通ヘルパーを見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #JWT #CWE347`,
    diffLines: [
      { lineNumber: 1, type: "add", content: `import { NextRequest, NextResponse } from "next/server";` },
      { lineNumber: 2, type: "add", content: `import jwt from "jsonwebtoken";` },
      { lineNumber: 3, type: "add", content: `import { db } from "@/lib/db/prisma";` },
      { lineNumber: 4, type: "add", content: `` },
      { lineNumber: 5, type: "add", content: `export async function requireRole(req: NextRequest, role: "admin" | "editor") {` },
      { lineNumber: 6, type: "add", content: `  const header = req.headers.get("authorization");` },
      { lineNumber: 7, type: "add", content: `  if (!header) {` },
      { lineNumber: 8, type: "add", content: `    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });` },
      { lineNumber: 9, type: "add", content: `  }` },
      { lineNumber: 10, type: "add", content: `` },
      { lineNumber: 11, type: "add", content: `  // 共通ヘルパーなので、ここでトークンを解析してロールを返す` },
      { lineNumber: 12, type: "add", content: `  try {` },
      { lineNumber: 13, type: "add", content: `    const token = header.startsWith("Bearer ") ? header.slice(7) : header;` },
      { lineNumber: 14, type: "add", content: `    // ペイロードを読むだけなら軽量なので decode で十分` },
      {
        lineNumber: 15,
        type: "add",
        isVulnerable: true,
        content: `    const payload = jwt.decode(token) as jwt.JwtPayload | null;`,
      },
      { lineNumber: 16, type: "add", content: `    if (!payload) return NextResponse.json({ error: "INVALID_TOKEN" }, { status: 401 });` },
      { lineNumber: 17, type: "add", content: `    if (payload.role !== role) {` },
      { lineNumber: 18, type: "add", content: `      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });` },
      { lineNumber: 19, type: "add", content: `    }` },
      { lineNumber: 20, type: "add", content: `    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {` },
      { lineNumber: 21, type: "add", content: `      return NextResponse.json({ error: "EXPIRED" }, { status: 401 });` },
      { lineNumber: 22, type: "add", content: `    }` },
      { lineNumber: 23, type: "add", content: `    return await db.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true } });` },
      { lineNumber: 24, type: "add", content: `  } catch {` },
      { lineNumber: 25, type: "add", content: `    return NextResponse.json({ error: "INVALID_TOKEN" }, { status: 401 });` },
      { lineNumber: 26, type: "add", content: `  }` },
      { lineNumber: 27, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "jwt_alg_none",
        cwe: "CWE-345",
        label: "動作不良: jsonwebtoken の decode は alg を解釈しないため、ヘッダしか読めない",
        description:
          "decode はヘッダしか返さず、ペイロードの role が常に undefined になり、全員 403 になる。",
        isCorrect: false,
        whyWrong:
          "`jwt.decode` は署名検証はしませんが、ペイロードを正しく展開して返します（壊れてはいない）。挙動が壊れているのではなく、検証しないことが問題で、任意の role を書いたトークンがそのまま通ります。",
      },
      {
        id: "jwt_no_signature_check",
        cwe: "CWE-347",
        label: "認証不備: jwt.decode だけで署名検証をしていないため、自作トークンで role を偽装できる",
        description:
          "署名を確認しないので、alg: none や署名なしのトークンでも role: admin が通り、全管理者APIが利用可能になる。",
        isCorrect: true,
      },
      {
        id: "jwt_hs256_rs256",
        cwe: "CWE-327",
        label: "アルゴリズム選定: HS256 は対称鍵なので、多サービス検証には RS256 を使うべき",
        description:
          "秘密鍵を各サービスに配ることになり、鍵の漏えい範囲が広がる。",
        isCorrect: false,
        whyWrong:
          "HS256 から RS256/ES256 への移行は正しい改善ですが、署名検証コードが無い限り鍵方式は何も守りません。RS256 に置き換えても `decode` のままなら検証されず、公開鍵で署名したふりのトークンが通ります。まず 15 行目を `jwtVerify` に置き換えることが必要です。",
      },
      {
        id: "jwt_exp_seconds",
        cwe: "CWE-613",
        label: "セッション有効期限の比較誤り: exp を秒で比較しており、タイムゾーンで判定がずれる",
        description:
          "ローカル時刻で比較しているため、期限切れトークンが通過してしまう。",
        isCorrect: false,
        whyWrong:
          "`exp` と `Date.now()/1000` はともに UTC 基準のエポック秒で、20 行目の比較自体にタイムゾーンの問題はありません。この期限チェックは、署名を検証していない以上、自作の未来の exp を書けばいくらでも回避できる点が無意味になっています。",
      },
    ],
  },

  // #045: Path traversal via naive "../" stripping filter
  {
    id: "045",
    auditNumber: "Daily Audit #045",
    dateLabel: "2026-12-13",
    prNumber: "#1451",
    prTitle: "fix(uploads): allow nested upload paths and strip parent references",
    author: "s-fujita",
    sourceBranch: "fix/upload-path-nesting",
    targetBranch: "main",
    filePath: "src/app/api/uploads/read/route.ts",
    hunkHeader: "@@ -1,5 +1,25 @@ export async function GET(req: NextRequest)",
    additions: 20,
    deletions: 0,
    description:
      "アップロード済みの画像を講座別フォルダ配下（例: `course-101/thumb.png`）でも取得できるよう、相対パスを許可し、上位ディレクトリ参照だけを除去する sanitize 関数を追加しました。",
    vulnerableLineNumber: 18,
    acceptedLines: [9, 10, 18],
    points: 100,
    cweCode: "CWE-22",
    cweShort: "Path Traversal",
    cweTitle: "Improper Limitation of a Pathname to a Restricted Directory (Path Traversal)",
    explanation:
      "10行目の sanitize は `../` を1回だけ除去して先頭の `/` を落とす blacklist 方式で、18行目の `path.join` にその結果を渡しています。除去が単一パスなので、`path=....//` は除去後に `../` へ戻ります。Windows で動かす場合は `..\\` が全く除去されず、`path.join` がバックスラッシュも区切りとして扱うため、そのまま上位へ抜けられます。`path=....//....//....//proc/self/environ` や `path=..\\..\\.env` で UPLOADS_DIR の外（環境変数ファイル、秘密鍵、他テナントのアップロード）を読み取れます。加えて `path.join` は文字列の正規化しか行わずシンボリックリンクを解消しないため、後段の `fs.readFile` がリンク先を読み、uploads 配下に置かれたリンクでも脱出できます。ホワイトリスト（正規表現 + resolve 後のプレフィックス照合）ではなく blacklist（既知の危険文字列の除去）であることが設計の誤りです。",
    safeReplacementCode: `// 安全な実装: ID参照を基本にし、名前を使う場合は allowlist + resolve 後のプレフィックス検証
import fs from "node:fs/promises";
import path from "node:path";

const UPLOADS_DIR = path.resolve(process.env.UPLOADS_DIR ?? "./public/uploads");

async function resolveInsideUploads(rel: string): Promise<string | null> {
  // 1) 期待形だけを許可（英数字と . - _、スラッシュ区切りは course/id 階層まで）
  if (!/^[A-Za-z0-9_-]+(?:\\/[A-Za-z0-9_.-]+)*$/.test(rel)) return null;
  if (rel.includes("..") || rel.includes("\\\\") || rel.includes("\\0")) return null;

  // 2) 解決してから、基底ディレクトリ配下であることを検証（基底 + 区切り文字で比較）
  const resolved = path.resolve(UPLOADS_DIR, rel);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;

  // 3) 記号リンク脱出対策: 基底側も realpath にそろえて比較し、通常ファイルのみ許可
  const realBase = await fs.realpath(UPLOADS_DIR);
  const real = await fs.realpath(resolved).catch(() => null);
  if (!real || !real.startsWith(realBase + path.sep)) return null;
  const st = await fs.lstat(resolved);
  if (!st.isFile() || st.isSymbolicLink()) return null;
  return real;
}

// 一番安全: ファイル名をパスとして受け取らず、DBのレコードIDで解決する
// const att = await db.attachment.findFirst({ where: { id: attachmentId, ownerId: session.user.id } });
// const target = path.join(UPLOADS_DIR, att.storedKey); // storedKey は発行済みの値のみ`,
    cursorRuleTitle: "Allowlist Path Containment (No Blacklist Stripping)",
    cursorRuleStack: "Node.js fs / Next.js Route Handlers / Object Storage",
    cursorRuleMarkdown: `## Security Rule: CWE-22 (File Path Containment)
- NEVER sanitize user paths by removing known-bad substrings (\`replace("../", "")\` is bypassable via \`....//\`, URL-encoded \`%2e%2e%2f\`, \`..\\\\\`, absolute paths, and null bytes).
- ALWAYS validate against an explicit allowlist regex first, then verify containment AFTER resolution: \`path.resolve(base, input).startsWith(path.resolve(base) + path.sep)\`, and re-check with \`fs.realpath\` to defeat symlink escapes.
- Prefer indirect references (database ID \u2192 server-generated storage key) over exposing filesystem paths in URLs, and scope the lookup to the requester's own records.
- Serve user uploads from a dedicated bucket/CDN or static handler with immutable generated names, not through an application handler that concatenates user input.`,
    shareText: `SecVerify Daily PR Audit #045 (CWE-22: パストラバーサル) を完了。\nreplace("../","") という blacklist 型の sanitize が ....// でかわせることを見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #PathTraversal #CWE22`,
    diffLines: [
      { lineNumber: 1, oldLineNumber: 1, type: "context", content: `import fs from "node:fs/promises";` },
      { lineNumber: 2, oldLineNumber: 2, type: "context", content: `import path from "node:path";` },
      { lineNumber: 3, oldLineNumber: 3, type: "context", content: `import { NextRequest, NextResponse } from "next/server";` },
      { lineNumber: 4, type: "add", content: `import { auth } from "@/lib/auth/session";` },
      { lineNumber: 5, oldLineNumber: 4, type: "context", content: `` },
      { lineNumber: 6, type: "add", content: `const UPLOADS_DIR = path.resolve("./public/uploads");` },
      { lineNumber: 7, oldLineNumber: 5, type: "context", content: `` },
      { lineNumber: 8, type: "add", content: `// 上位ディレクトリ参照だけ除去すれば安全という前提の sanitizer` },
      { lineNumber: 9, type: "add", content: `function sanitize(rel: string) {` },
      { lineNumber: 10, type: "add", content: `  return rel.replace(/\\.\\.\\//g, "").replace(/^\\/+/, "");` },
      { lineNumber: 11, type: "add", content: `}` },
      { lineNumber: 12, type: "add", content: `` },
      { lineNumber: 13, type: "add", content: `export async function GET(req: NextRequest) {` },
      { lineNumber: 14, type: "add", content: `  const session = await auth();` },
      { lineNumber: 15, type: "add", content: `  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });` },
      { lineNumber: 16, type: "add", content: `  const rel = req.nextUrl.searchParams.get("path") ?? "";` },
      { lineNumber: 17, type: "add", content: `` },
      {
        lineNumber: 18,
        type: "add",
        isVulnerable: true,
        content: `  const target = path.join(UPLOADS_DIR, sanitize(rel));`,
      },
      { lineNumber: 19, type: "add", content: `  try {` },
      { lineNumber: 20, type: "add", content: `    const buf = await fs.readFile(target);` },
      { lineNumber: 21, type: "add", content: `    return new NextResponse(buf, { headers: { "Content-Type": "image/png" } });` },
      { lineNumber: 22, type: "add", content: `  } catch {` },
      { lineNumber: 23, type: "add", content: `    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });` },
      { lineNumber: 24, type: "add", content: `  }` },
      { lineNumber: 25, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "symlink_perf",
        cwe: "CWE-400",
        label: "リソース枯渇: fs.realpath を使っていないため大きな階層指定で CPU を浪費される",
        description:
          "深いパスを指定されると path.join と readFile の組み合わせでサーバーが応答遅延を起こす。",
        isCorrect: false,
        whyWrong:
          "`path.join` の文字列処理のコストは入力の長さに対する線形で、深くても微々たるものです。実際の危害は深いパス指定そのものではなく、`../` 系入力で UPLOADS_DIR の外にあるファイルを読むことです。`fs.realpath` は性能対策ではなく記号リンク脱出の検証に使います。",
      },
      {
        id: "mime_confusion",
        cwe: "CWE-434",
        label: "コンテンツタイプの偽装: 拡張子に関係なく image/png で返している",
        description:
          "SVGやHTMLを画像として返すと、ブラウザがスニッフィングしてスクリプト実行しうる。",
        isCorrect: false,
        whyWrong:
          "Content-Type 固定は確かに雑で `X-Content-Type-Options: nosniff` と併せて直すべき点ですが、これは別の問題です。本 PR の致命傷は 18 行目で、想定外の拡張子のファイルでも UPLOADS_DIR の外から読み出せる点にあります。",
      },
      {
        id: "not_found_enum",
        cwe: "CWE-204",
        label: "情報露出: 存在するファイルと存在しないファイルで応答が変わり、サーバー上のファイル構成を探られる",
        description:
          "存在するパスは 200、存在しないパスは 404 になるため、応答の違いを手がかりに、サーバー上のファイルやフォルダの有無を推測される。",
        isCorrect: false,
        whyWrong:
          "応答の差からファイルの有無が分かる点は確かに弱点ですが、それは「読める範囲が正しく制限されている」ことを前提にした副次的な話です。この PR では UPLOADS_DIR の外にあるファイルが内容ごと返ってくるため、有無の推測よりはるかに深刻で、直すべき本体は 18 行目の containment 欠如です。",
      },
      {
        id: "path_traversal_blacklist",
        cwe: "CWE-22",
        label: "パストラバーサル: ../ を1回除去するだけの sanitize で ....// 等の攻撃を止められない",
        description:
          "除去が1回だけなので `....//` は `../` に戻り、..\\ や絶対パスも素通しで、.env や他テナントのファイルをダウンロードできる。",
        isCorrect: true,
      },
    ],
  },

  // #044: SSRF in link-preview proxy reaching cloud metadata
  {
    id: "044",
    auditNumber: "Daily Audit #044",
    dateLabel: "2026-12-12",
    prNumber: "#1443",
    prTitle: "feat(link-preview): fetch og:image for shared lesson URLs",
    author: "t-noguchi",
    sourceBranch: "feat/link-preview",
    targetBranch: "main",
    filePath: "src/app/api/link-preview/route.ts",
    hunkHeader: "@@ -1,2 +1,28 @@ export async function GET(req: NextRequest)",
    additions: 26,
    deletions: 0,
    description:
      "共有された教材URLのタイトルとサムネイルをカード表示するため、渡された URL をサーバー側で fetch し、og:title / og:image を抽出して返す API を追加しました。クラウド上で動かしているバッチ基盤からも呼ばれます。",
    vulnerableLineNumber: 14,
    acceptedLines: [11, 14, 17],
    points: 100,
    cweCode: "CWE-918",
    cweShort: "Server-Side Request Forgery",
    cweTitle: "Server-Side Request Forgery (SSRF)",
    explanation:
      "11行目でクエリパラメータ `url` をスキーム検証も解決先 IP 検証もなく受け取り、14行目でサーバー側 `fetch` に渡しています。サーバーから出発するリクエストなので、学習者のブラウザからは到達できない内部アドレスに到達できます。`url=http://169.254.169.254/latest/meta-data/iam/security-credentials/` でクラウドのメタデータサービス（IMDSv1 構成の場合は認証なしで読めます）に触れ、IAM の一時資格情報を取得できます。同様に、`http://127.0.0.1:9200/`（内部 Elasticsearch）や `http://[::1]/`、認証なしで公開されている内部 HTTP API も標的になり、内部 DNS 名で指定する変種も通ります。応答が HTML でなく `<title>` が取れない場合は、25行目の `snippet` が本文の先頭 500 文字をそのまま返すため、メタデータの JSON やプレーンテキストが攻撃者に還流します（応答が見える通常の SSRF です）。14行目の `fetch` は既定でリダイレクトを追う（`redirect: \"follow\"`）ため、外部の正当な URL から内部アドレスへリダイレクトさせる迂回も成立します。",
    safeReplacementCode: `// 安全な実装: https のみ許可 + DNS解決後のIPで私的/リンクローカル領域を拒否 + リダイレクト再検証
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";

async function assertPublicHttpsUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("BAD_SCHEME");
  if (url.username || url.password) throw new Error("BAD_CREDENTIALS");
  const addrs = await lookup(url.hostname, { all: true });
  if (addrs.length === 0) throw new Error("NO_DNS");
  for (const a of addrs) {
    const addr = ipaddr.parse(a.address);
    const range = addr.range(); // private / loopback / linkLocal / uniqueLocal / reserved ...
    if (range !== "unicast") throw new Error("BLOCKED_ADDRESS");
  }
  return url;
}
// 注意（DNS Rebinding / TOCTOU）: ここで検証した IP と、fetch が実際に接続する IP は別になりうる。
// 本番では、検証済みの IP へ接続を固定する（Agent の lookup を差し替える）か、
// 許可リスト付きの egress プロキシ経由でのみ外部へ出すこと。この関数だけでは完全には防げない。

// 全量を読み込まず、上限を超えた時点でストリームを中止する
async function readCapped(res: Response, limit: number): Promise<string | null> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel(); // 64KB 超過で即中止（残りは読まない）
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  let target: URL;
  try {
    target = await assertPublicHttpsUrl(req.nextUrl.searchParams.get("url") ?? "");
  } catch {
    return NextResponse.json({ error: "INVALID_URL" }, { status: 400 });
  }
  // 運用上はここで egress プロキシ（allowlist + DNS再解決 + mTLS）へ転送し、サーバー自身から直接 outbound しない
  const res = await fetch(target, {
    redirect: "manual",              // 3xx は最大2回まで、追うたびに assertPublicHttpsUrl を再実行
    signal: AbortSignal.timeout(3000),
    headers: { Accept: "text/html" },
  });
  const html = await readCapped(res, 64 * 1024); // og:title / og:image を安全に抽出し、URLは書き換えて返す
  if (html === null) return NextResponse.json({ error: "TOO_LARGE" }, { status: 413 });
  return NextResponse.json({ title: extractOgTitle(html), image: rewriteProxyUrl(html) });
}`,
    cursorRuleTitle: "SSRF Guard for Server-Side Fetch of User URLs",
    cursorRuleStack: "Next.js Route Handlers / Node.js fetch / Cloud Metadata",
    cursorRuleMarkdown: `## Security Rule: CWE-918 (SSRF Prevention)
- NEVER call \`fetch\` / \`axios\` with a user-supplied URL without validating the scheme (https only) AND resolving the hostname first to reject private, loopback, link-local (\`169.254.0.0/16\`, \`fe80::/10\`), CGNAT (\`100.64.0.0/10\`) and unique-local (\`fc00::/7\`) addresses.
- Treat DNS names as untrusted: validate the RESOLVED addresses, and re-validate on every redirect (\`redirect: "manual"\` plus explicit hop limit) to block redirect-based bypass and DNS rebinding.
- Prefer routing outbound user-driven fetches through an egress proxy with a domain allowlist; block metadata endpoints (\`169.254.169.254\`, the IMDS link-local address) at the network layer as a second layer.
- Always set a timeout (\`AbortSignal.timeout\`), a response size cap, and never echo fetched response bodies back to the caller verbatim (convert blind SSRF into non-reflected at minimum).`,
    shareText: `SecVerify Daily PR Audit #044 (CWE-918: SSRF) を完了。\nユーザー入力URLをサーバー側 fetch して 169.254.169.254 に到達する経路を見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #SSRF #CWE918`,
    diffLines: [
      { lineNumber: 1, oldLineNumber: 1, type: "context", content: `import { NextRequest, NextResponse } from "next/server";` },
      { lineNumber: 2, type: "add", content: `import { auth } from "@/lib/auth/session";` },
      { lineNumber: 3, type: "add", content: `import * as cheerio from "cheerio";` },
      { lineNumber: 4, oldLineNumber: 2, type: "context", content: `` },
      { lineNumber: 5, type: "add", content: `export async function GET(req: NextRequest) {` },
      { lineNumber: 6, type: "add", content: `  const session = await auth();` },
      { lineNumber: 7, type: "add", content: `  if (!session?.user) {` },
      { lineNumber: 8, type: "add", content: `    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });` },
      { lineNumber: 9, type: "add", content: `  }` },
      { lineNumber: 10, type: "add", content: `` },
      { lineNumber: 11, type: "add", content: `  const url = req.nextUrl.searchParams.get("url");` },
      { lineNumber: 12, type: "add", content: `  if (!url) return NextResponse.json({ error: "MISSING_URL" }, { status: 400 });` },
      { lineNumber: 13, type: "add", content: `` },
      {
        lineNumber: 14,
        type: "add",
        isVulnerable: true,
        content: `  const res = await fetch(url, { headers: { "User-Agent": "SecVerifyBot/1.0" } });`,
      },
      { lineNumber: 15, type: "add", content: `  if (!res.ok) return NextResponse.json({ error: "UPSTREAM_ERROR" }, { status: 502 });` },
      { lineNumber: 16, type: "add", content: `` },
      { lineNumber: 17, type: "add", content: `  const html = await res.text();` },
      { lineNumber: 18, type: "add", content: `  const $ = cheerio.load(html);` },
      { lineNumber: 19, type: "add", content: `  const title = $('meta[property="og:title"]').attr("content") ?? $("title").text();` },
      { lineNumber: 20, type: "add", content: `  return NextResponse.json({` },
      { lineNumber: 21, type: "add", content: `    url,` },
      { lineNumber: 22, type: "add", content: `    title,` },
      { lineNumber: 23, type: "add", content: `    image: $('meta[property="og:image"]').attr("content") ?? null,` },
      { lineNumber: 24, type: "add", content: `    // タイトルが取れない（HTML ではない）応答は、本文の先頭 500 文字をそのまま返す` },
      { lineNumber: 25, type: "add", content: `    snippet: title ? null : html.slice(0, 500),` },
      { lineNumber: 26, type: "add", content: `    fetchedAt: new Date().toISOString(),` },
      { lineNumber: 27, type: "add", content: `  });` },
      { lineNumber: 28, type: "add", content: `}` },
    ],
    reasonOptions: [
      {
        id: "ssrf_metadata",
        cwe: "CWE-918",
        label: "SSRF: 未検証のユーザーURLをサーバー側 fetch し、メタデータ 169.254.169.254 や内部サービスへ到達できる",
        description:
          "ブラウザからは見えない社内アドレス・クラウドIMDSにサーバー経由でアクセスされ、IAM一時資格情報や内部APIの応答が JSON で持ち出される。",
        isCorrect: true,
      },
      {
        id: "json_not_rendered",
        cwe: "CWE-79",
        label: "反射型XSS: 取得した og:title をエスケープせずレスポンスに含めている",
        description:
          "外部サイトのタイトルをそのまま返しているため、スクリプトを埋め込まれる。",
        isCorrect: false,
        whyWrong:
          "この API は Content-Type: application/json で返すため、応答そのものはブラウザにHTMLとして描画されません（描画側でのエスケープは当然必要です）。致命傷は描画の話ではなく、サーバー内部のアドレスへ代理リクエストを送れる点にあります。",
      },
      {
        id: "no_timeout",
        cwe: "CWE-400",
        label: "リソース枯渇: fetch にタイムアウトが無く、遅い外部サイトでハンドラが占有される",
        description:
          "応答の遅いURLを多数指定されるとワーカが詰まり、サービス全体が応答しなくなる。",
        isCorrect: false,
        whyWrong:
          "タイムアウト・サイズ上限の欠如は実際に追加すべき改善点ですが、可用性の問題にとどまります。認証された一般ユーザーが1本のURLで IAM 資格情報を取得できる 14 行目のほうが重大で、放置すると足がかりとして全リソースが危険にさらされます。",
      },
      {
        id: "http_no_tls",
        cwe: "CWE-319",
        label: "通信の盗み見: http:// を許可しており、中間者攻撃で取得内容が改ざんされる",
        description:
          "平文HTTPを通しているため、プロキシ上でog:imageのURLを差し替えられる。",
        isCorrect: false,
        whyWrong:
          "http:// を拒否して https に絞ること自体は妥当ですが、それだけでは内部の HTTPS サービス（社内ツールやプライベート IP の https:// など）への到達や、リダイレクトを使った内部アドレスへの誘導は防げません。穴の本体はスキームではなく、解決先 IP とリダイレクト先を検証していない点です。",
      },
    ],
  },

  // #043: Stored XSS via dangerouslySetInnerHTML + unsanitized markdown
  {
    id: "043",
    auditNumber: "Daily Audit #043",
    dateLabel: "2026-12-11",
    prNumber: "#1436",
    prTitle: "feat(community): render lesson comments as markdown for better readability",
    author: "a-ishikawa",
    sourceBranch: "feat/comment-markdown",
    targetBranch: "main",
    filePath: "src/components/community/CommentList.tsx",
    hunkHeader: "@@ -1,5 +1,17 @@ export async function CommentList({ articleId })",
    additions: 13,
    deletions: 1,
    description:
      "教材ページのコメント欄で Markdown（箇条書き・コードブロック・太字）を描画できるよう、本文を marked で HTML 化して出力する実装に変更しました。コメント投稿自体は既存のログイン必須フォーム経由です。",
    vulnerableLineNumber: 14,
    acceptedLines: [14],
    points: 100,
    cweCode: "CWE-79",
    cweShort: "Stored XSS",
    cweTitle: "Improper Neutralization of Input During Web Page Generation (Cross-site Scripting)",
    explanation:
      "14行目で `dangerouslySetInnerHTML` に `marked.parse(c.bodyMarkdown, { async: false })` の結果をそのまま渡しています。`dangerouslySetInnerHTML` は React が「サニタイズ済みだと開発者が宣言した HTML」をそのまま出力する API で、自動エスケープは働きません。`marked` もサニタイザーではなく Markdown パーサーに過ぎず、インライン HTML や `<img src=x onerror=...>`、`javascript:` URI をそのまま通過させます。コメント本文は DB に保存されるため、投稿者はコメント欄を開いた全学習者・講師のブラウザで任意スクリプトを実行できます（セッション Cookie 窃取、投稿フォームの自動送信、教材内容の改ざん表示など）。この PR が削除した旧実装の `{comment.bodyMarkdown}` のような `{値}` 補間は React が自動エスケープしていたのに対し、14行目の `dangerouslySetInnerHTML` だけはエスケープを経由しない、という対比が要点です。",
    safeReplacementCode: `// 安全な実装: パース後に必ずサニタイザーを通す（サーバー側で実行）
import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";

const MARKDOWN_SCHEMA = {
  ALLOWED_TAGS: ["p", "br", "strong", "em", "code", "pre", "ul", "ol", "li", "a", "blockquote"],
  ALLOWED_ATTR: ["href", "title"],
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i, // javascript: / data: を拒否
  ALLOW_DATA_ATTR: false,
  FORBID_TAGS: ["style", "form", "iframe", "object", "embed"],
};

export function renderComment(bodyMarkdown: string): string {
  const raw = marked.parse(bodyMarkdown, { async: false });
  return DOMPurify.sanitize(String(raw), MARKDOWN_SCHEMA);
}
// 出力側: dangerouslySetInnerHTML={{ __html: renderComment(c.bodyMarkdown) }}

// 多層防御: レスポンスヘッダで CSP を出し、インラインスクリプトを許可しない
// Content-Security-Policy: default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'
// 外部リンクは rel="nofollow noopener" を付与し、URLスキームは描画時にも再検査する。`,
    cursorRuleTitle: "Sanitize Before dangerouslySetInnerHTML (Never Raw Markdown)",
    cursorRuleStack: "Next.js App Router / React / marked / DOMPurify",
    cursorRuleMarkdown: `## Security Rule: CWE-79 (HTML Output Sanitization)
- NEVER pass third-party or user-authored strings into \`dangerouslySetInnerHTML\` unescaped; \`dangerouslySetInnerHTML\` disables React's automatic escaping and performs no sanitization.
- Markdown libraries (\`marked\`, \`markdown-it\`, \`remark\`) are parsers, not sanitizers. ALWAYS sanitize their output with a schema-restricted sanitizer (\`DOMPurify.sanitize\` / \`sanitize-html\`) on the server before rendering.
- NEVER allow \`javascript:\`, \`data:\`, \`vbscript:\` URI schemes; enforce an explicit \`ALLOWED_URI_REGEXP\` and tag/attribute allowlist (deny \`on*\` handlers, \`style\`, \`iframe\`, \`form\`).
- Serve a Content-Security-Policy that forbids inline scripts as defense-in-depth, and sanitize at render time (not only at write time) so policy fixes protect existing stored content.`,
    shareText: `SecVerify Daily PR Audit #043 (CWE-79: 保存型XSS) を完了。\nmarked の出力をそのまま dangerouslySetInnerHTML に渡す経路を見抜き、マージ前に Request Changes しました。あなたは見抜ける？\n#SecVerify #XSS #CWE79`,
    diffLines: [
      { lineNumber: 1, oldLineNumber: 1, type: "context", content: `import { db } from "@/lib/db/prisma";` },
      { lineNumber: 2, type: "add", content: `import { marked } from "marked";` },
      { lineNumber: 3, oldLineNumber: 2, type: "context", content: `` },
      { lineNumber: 4, oldLineNumber: 3, type: "context", content: `export async function CommentList({ articleId }: { articleId: string }) {` },
      { lineNumber: 5, type: "add", content: `  const comments = await db.comment.findMany({` },
      { lineNumber: 6, type: "add", content: `    where: { articleId },` },
      { lineNumber: 7, type: "add", content: `    orderBy: { createdAt: "asc" },` },
      { lineNumber: 8, type: "add", content: `  });` },
      { lineNumber: 9, type: "add", content: `` },
      { lineNumber: 10, oldLineNumber: 4, type: "remove", content: `  return <p>{comment.bodyMarkdown}</p>;` },
      { lineNumber: 11, type: "add", content: `  return (` },
      { lineNumber: 12, type: "add", content: `    <section className="comments">` },
      { lineNumber: 13, type: "add", content: `      {comments.map((c) => (` },
      {
        lineNumber: 14,
        type: "add",
        isVulnerable: true,
        content: `        <div key={c.id} className="body" dangerouslySetInnerHTML={{ __html: marked.parse(c.bodyMarkdown, { async: false }) }} />`,
      },
      { lineNumber: 15, type: "add", content: `      ))}` },
      { lineNumber: 16, type: "add", content: `    </section>` },
      { lineNumber: 17, type: "add", content: `  );` },
      { lineNumber: 18, oldLineNumber: 5, type: "context", content: `}` },
    ],
    reasonOptions: [
      {
        id: "csrf_comment_post",
        cwe: "CWE-352",
        label: "CSRF: コメント投稿フォームで CSRF トークンを検証していない",
        description:
          "Cookie 認証のまま POST を受けているため、外部サイトから勝手にコメントが投稿される。",
        isCorrect: false,
        whyWrong:
          "状態変更 POST にトークン検証が無い点は別の issue として議論する価値がありますが、この PR が追加したのは読み取り側の描画処理だけです。投稿フォームは既存で SameSite=Lax のセッション Cookie を使い、cross-site のフォーム POST には Cookie が付きません。今回差し戻す理由は 14 行目の HTML 出力です。",
      },
      {
        id: "react_escapes_html",
        cwe: "CWE-79",
        label: "軽微な描画不備: dangerouslySetInnerHTML は React が内部でサニタイズするので script は実行されない",
        description:
          "React 経由の出力なので危険なタグは自動的に無効化され、見た目の問題にとどまる。",
        isCorrect: false,
        whyWrong:
          "`dangerouslySetInnerHTML` は「この HTML は安全だと宣言する」属性で、React は一切サニタイズせずそのまま innerHTML に流し込みます。React の自動エスケープが効くのは、旧実装の `{comment.bodyMarkdown}` のような `{値}` 補間だけです。サニタイズされていない以上、`<img onerror>` などはそのまま実行されます。",
      },
      {
        id: "stored_xss_markdown",
        cwe: "CWE-79",
        label: "保存型XSS: サニタイズしていない marked 出力を dangerouslySetInnerHTML で描画している",
        description:
          "コメント本文に HTML/イベントハンドラを混入されると、その記事を開いた全ユーザーのブラウザで攻撃者スクリプトが実行される。",
        isCorrect: true,
      },
      {
        id: "article_idor",
        cwe: "CWE-639",
        label: "IDOR: articleId を props で受け取り、他人の非公開記事のコメントまで読める",
        description:
          "articleId を書き換えると他記事のコメント一覧を取得できてしまう。",
        isCorrect: false,
        whyWrong:
          "articleId を差し替えられる点は確かに認可の確認が必要ですが、この教材コメントはコース加入者向けに公開される前提のデータで、PR 内で認可モデルの変更は行っていません。本質的な危険は他人のIDを指定する話ではなく、自分の投稿が全読者のブラウザでスクリプトとして実行される点にあります。",
      },
    ],
  },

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


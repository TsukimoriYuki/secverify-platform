import { InvoiceRecord, PatchOption } from "@/types/platform";

export const AUTHENTICATED_USER = {
  userId: "usr_8821",
  name: "田中 健太",
  email: "k.tanaka@tenant-a.example.com",
  tenantId: "TEN-4402",
  tenantName: "株式会社アーククラウド開発",
  role: "billing_viewer",
};

// HS256 JWT (iat: 2026-12-09 13:30 JST, exp: +1h) encoding header {"alg":"HS256","typ":"JWT"}
// and payload {"sub":"usr_8821","email":"k.tanaka@tenant-a.example.com","tenant_id":"TEN-4402","role":"billing_viewer","iat":1796790600,"exp":1796794200}
export const MOCK_JWT_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfODgyMSIsImVtYWlsIjoiay50YW5ha2FAdGVuYW50LWEuZXhhbXBsZS5jb20iLCJ0ZW5hbnRfaWQiOiJURU4tNDQwMiIsInJvbGUiOiJiaWxsaW5nX3ZpZXdlciIsImlhdCI6MTc5Njc5MDYwMCwiZXhwIjoxNzk2Nzk0MjAwfQ.9f8a4c2e1b7d60a3f5c8e2d1a9b4c7f0e3a6d8b2c1a";

export const MOCK_JWT_DECODED = {
  sub: "usr_8821",
  email: "k.tanaka@tenant-a.example.com",
  tenant_id: "TEN-4402",
  role: "billing_viewer",
  iat: 1796790600,
  exp: 1796794200,
};

export const INVOICE_DATABASE: Record<string, InvoiceRecord> = {
  "1042": {
    id: "1042",
    invoiceNumber: "INV-2026-1042",
    tenantId: "TEN-4402",
    tenantName: "株式会社アーククラウド開発",
    billingContact: "経理部 請求管理担当",
    billingEmail: "billing@tenant-a.example.com",
    billingAddress: "東京都渋谷区道玄坂 2-10-12 アーバンオフィス 7F",
    corporateTaxId: "T4011001094402",
    issuedAt: "2026-12-01",
    dueAt: "2026-12-31",
    status: "PAID",
    paymentMethod: "Corporate Visa **** 4821",
    totalJpy: 184800,
    internalNotes: "Standard Business Plan / Auto-debit confirmed.",
    lineItems: [
      {
        sku: "PLAN-BIZ-SEAT",
        description: "AcmeCloud Business Workspace (24 seats)",
        quantity: 24,
        unitPriceJpy: 4500,
        subtotalJpy: 108000,
      },
      {
        sku: "AUDIT-LOG-90D",
        description: "SIEM Audit Log Retention Add-on (90 days)",
        quantity: 1,
        unitPriceJpy: 60000,
        subtotalJpy: 60000,
      },
      {
        sku: "TAX-JP-10",
        description: "消費税 (10%)",
        quantity: 1,
        unitPriceJpy: 16800,
        subtotalJpy: 16800,
      },
    ],
  },
  "1041": {
    id: "1041",
    invoiceNumber: "INV-2026-1041",
    tenantId: "TEN-1088",
    tenantName: "クロスブリッジ・ホールディングス株式会社",
    billingContact: "財務統括室 佐藤 誠一",
    billingEmail: "s.sato-finance@crossbridge-hd.co.jp",
    billingAddress: "東京都千代田区丸の内 1-6-5 クロスブリッジタワー 22F",
    corporateTaxId: "T8010001031088",
    issuedAt: "2026-12-01",
    dueAt: "2026-12-25",
    status: "OPEN",
    paymentMethod: "銀行振込 (みずほ銀行 東京営業部 口座末尾 9104)",
    totalJpy: 1584000,
    internalNotes:
      "[CONFIDENTIAL] Enterprise NDA契約・特別ボリューム割引 28% 適用済。次期M&A子会社統合に伴うSSOドメイン追加予定。",
    lineItems: [
      {
        sku: "PLAN-ENT-CORE",
        description: "AcmeCloud Enterprise Dedicated Cluster (Tokyo-AZ1)",
        quantity: 1,
        unitPriceJpy: 980000,
        subtotalJpy: 980000,
      },
      {
        sku: "PLAN-ENT-SEAT",
        description: "Enterprise Seat License (120 seats / NDA 28% off)",
        quantity: 120,
        unitPriceJpy: 3833,
        subtotalJpy: 460000,
      },
      {
        sku: "TAX-JP-10",
        description: "消費税 (10%)",
        quantity: 1,
        unitPriceJpy: 144000,
        subtotalJpy: 144000,
      },
    ],
  },
  "1040": {
    id: "1040",
    invoiceNumber: "INV-2026-1040",
    tenantId: "TEN-0912",
    tenantName: "ノーザンロジスティクス株式会社",
    billingContact: "情報システム部 高橋 亮",
    billingEmail: "it-procurement@northern-logistics.jp",
    billingAddress: "北海道札幌市中央区北3条西4-1-1 14F",
    corporateTaxId: "T2430001070912",
    issuedAt: "2026-11-28",
    dueAt: "2026-12-28",
    status: "OVERDUE",
    paymentMethod: "請求書払い (Net 30)",
    totalJpy: 418000,
    internalNotes: "督促1回目送信済 (2026-12-05)。経理承認遅延の連絡あり。",
    lineItems: [
      {
        sku: "PLAN-BIZ-SEAT",
        description: "AcmeCloud Business Workspace (80 seats)",
        quantity: 80,
        unitPriceJpy: 4500,
        subtotalJpy: 360000,
      },
      {
        sku: "API-QUOTA-5M",
        description: "High-Throughput Webhook & API Tier (5M req/mo)",
        quantity: 1,
        unitPriceJpy: 20000,
        subtotalJpy: 20000,
      },
      {
        sku: "TAX-JP-10",
        description: "消費税 (10%)",
        quantity: 1,
        unitPriceJpy: 38000,
        subtotalJpy: 38000,
      },
    ],
  },
};

export const PATCH_OPTIONS: PatchOption[] = [
  {
    id: "A",
    title: "Option A: クライアント送信ヘッダ（X-Tenant-Id）による照合",
    summary: "リクエストヘッダ X-Tenant-Id と請求書の tenant_id を比較して認可する",
    filePath: "src/routes/invoices.ts",
    isCorrect: false,
    diffLines: [
      { type: "context", lineNoOld: 14, lineNoNew: 14, content: "router.get('/api/invoices/:id', requireAuth, async (req, res) => {" },
      { type: "context", lineNoOld: 15, lineNoNew: 15, content: "  const invoiceId = Number(req.params.id);" },
      { type: "remove", lineNoOld: 16, content: "  const invoice = await db.invoices.findUnique({ where: { id: invoiceId } });" },
      { type: "add", lineNoNew: 16, content: "  const requestedTenant = req.header('X-Tenant-Id');" },
      { type: "add", lineNoNew: 17, content: "  const invoice = await db.invoices.findFirst({" },
      { type: "add", lineNoNew: 18, content: "    where: { id: invoiceId, tenantId: requestedTenant }," },
      { type: "add", lineNoNew: 19, content: "  });" },
      { type: "context", lineNoOld: 17, lineNoNew: 20, content: "  if (!invoice) return res.status(404).json({ error: 'NOT_FOUND' });" },
      { type: "context", lineNoOld: 18, lineNoNew: 21, content: "  return res.status(200).json(invoice);" },
      { type: "context", lineNoOld: 19, lineNoNew: 22, content: "});" },
    ],
    reviewFeedback:
      "不正解: X-Tenant-Id ヘッダはクライアント側で任意に改ざん可能です。攻撃者が X-Tenant-Id: TEN-1088 を付与すれば依然として他テナントの請求書を取得でき、CWE-639 は解消されません。",
  },
  {
    id: "B",
    title: "Option B: 検証済みJWTクレーム（req.auth.tenantId）でサーバー側クエリを強制スコープ化",
    summary: "認証ミドルウェアで署名検証された tenantId をDBクエリ条件と所有権チェックに必須適用する",
    filePath: "src/routes/invoices.ts",
    isCorrect: true,
    diffLines: [
      { type: "context", lineNoOld: 14, lineNoNew: 14, content: "router.get('/api/invoices/:id', requireAuth, async (req, res) => {" },
      { type: "context", lineNoOld: 15, lineNoNew: 15, content: "  const invoiceId = Number(req.params.id);" },
      { type: "remove", lineNoOld: 16, content: "  const invoice = await db.invoices.findUnique({ where: { id: invoiceId } });" },
      { type: "add", lineNoNew: 16, content: "  const authTenantId = req.auth.tenantId; // Verified from signed JWT" },
      { type: "add", lineNoNew: 17, content: "  const invoice = await db.invoices.findFirst({" },
      { type: "add", lineNoNew: 18, content: "    where: { id: invoiceId, tenantId: authTenantId }," },
      { type: "add", lineNoNew: 19, content: "  });" },
      { type: "add", lineNoNew: 20, content: "  if (!invoice) {" },
      { type: "add", lineNoNew: 21, content: "    // 他社の請求書も存在しない請求書も同じ 404（存在の有無を外に漏らさない）" },
      { type: "add", lineNoNew: 22, content: "    auditLog.warn('invoice.not_found_or_denied', { sub: req.auth.sub, invoiceId, authTenantId });" },
      { type: "add", lineNoNew: 23, content: "    return res.status(404).json({ error: 'NOT_FOUND' });" },
      { type: "add", lineNoNew: 24, content: "  }" },
      { type: "remove", lineNoOld: 17, content: "  if (!invoice) return res.status(404).json({ error: 'NOT_FOUND' });" },
      { type: "context", lineNoOld: 18, lineNoNew: 25, content: "  return res.status(200).json(invoice);" },
      { type: "context", lineNoOld: 19, lineNoNew: 26, content: "});" },
    ],
    reviewFeedback:
      "正解: 署名検証済み JWT の tenantId を検索条件に必ず含めているため、ID を変えても他社の請求書は取得できません。さらに「他社の請求書」と「存在しない請求書」をどちらも同じ 404 で返すので、どの ID が存在するかを外から探ること（ID 列挙）もできません。拒否は監査ログに記録しています。",
  },
  {
    id: "C",
    title: "Option C: 認証ユーザーのロール（billing_viewer）検証のみを追加",
    summary: "JWT内の role が billing_viewer または admin であることを確認してから返却する",
    filePath: "src/routes/invoices.ts",
    isCorrect: false,
    diffLines: [
      { type: "context", lineNoOld: 14, lineNoNew: 14, content: "router.get('/api/invoices/:id', requireAuth, async (req, res) => {" },
      { type: "context", lineNoOld: 15, lineNoNew: 15, content: "  const invoiceId = Number(req.params.id);" },
      { type: "add", lineNoNew: 16, content: "  if (!['billing_viewer', 'admin'].includes(req.auth.role)) {" },
      { type: "add", lineNoNew: 17, content: "    return res.status(403).json({ error: 'INSUFFICIENT_ROLE' });" },
      { type: "add", lineNoNew: 18, content: "  }" },
      { type: "context", lineNoOld: 16, lineNoNew: 19, content: "  const invoice = await db.invoices.findUnique({ where: { id: invoiceId } });" },
      { type: "context", lineNoOld: 17, lineNoNew: 20, content: "  if (!invoice) return res.status(404).json({ error: 'NOT_FOUND' });" },
      { type: "context", lineNoOld: 18, lineNoNew: 21, content: "  return res.status(200).json(invoice);" },
      { type: "context", lineNoOld: 19, lineNoNew: 22, content: "});" },
    ],
    reviewFeedback:
      "不正解: 機能レベルの認可（RBAC）のみでは、同じ billing_viewer ロールを持つ別テナント間のオブジェクト越境（水平権限昇格）を防げません。リソース所有者（tenantId）との紐付け検証が不可欠です。",
  },
];

export const CWE639_DIGEST_CARD = {
  cweCode: "CWE-639",
  cweName: "Authorization Bypass Through User-Controlled Key (IDOR)",
  owaspRef: "OWASP API1:2023 — Broken Object Level Authorization",
  labId: "LAB-WEB-014",
  summary:
    "URLパスやクエリパラメータで受け取った主キー（invoice_id）のみを条件にDBレコードを取得し、認証済みトークンの所有者（tenant_id）との照合を行わないことで発生するオブジェクトレベル認可不備。",
  impactScope:
    "連番・推測可能なIDを列挙するだけで、他テナントの請求書・担当者連絡先・口座情報・NDA割引条件などの機密データが全件漏洩する（CVSS v3.1: 6.5 Medium / AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N。攻撃にはログインが必要なため PR:L）。",
  remediationRule:
    "署名検証済みのJWT/セッションから取得した tenant_id を、データアクセス層の WHERE 句に必須条件として結合する。権限外と存在しないIDはどちらも同じ 404 を返して ID 列挙を防ぎ、拒否は監査ログに記録する。",
  uniqueSeed: "seed_8821_b40f",
  shareText: `SecVerify Learn Lab (LAB-WEB-014 / CWE-639: IDOR) を完了しました。\nマルチテナント請求APIの水平権限昇格を再現し、署名検証済みJWTの tenant_id によるサーバーサイド認可（存在有無を漏らさない404統一）まで検証完了。\n#SecVerify #WebSecurity #CWE639`,
  cursorRuleMarkdown: `## Security Rule: CWE-639 (Object-Level Authorization / Anti-IDOR)
- NEVER query tenant-owned or user-owned records solely by primary key from \`req.params\`, \`req.query\`, or \`req.body\`.
- ALWAYS derive \`tenantId\` / \`userId\` exclusively from verified server-side session or signed JWT claims (\`req.auth.tenantId\`) — NEVER trust client-supplied headers such as \`X-Tenant-Id\`.
- ALWAYS scope every read/update/delete query with the ownership predicate (e.g., \`where: { id: resourceId, tenantId: req.auth.tenantId }\`) and emit a structured security audit log when authorization fails.
- Return the same \`404 Not Found\` for "belongs to another tenant" and "does not exist" so attackers cannot enumerate valid IDs.
- Prefer non-sequential identifiers (UUIDv7 / ULID) as defense-in-depth, while keeping server-side ownership checks mandatory.`,
};


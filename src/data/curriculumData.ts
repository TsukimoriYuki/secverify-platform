import {
  CurriculumStageMeta,
  PatchOption,
  PlayableStageId,
  StageDigestCarte,
} from "@/types/platform";
import { CWE639_DIGEST_CARD, PATCH_OPTIONS as IDOR_PATCH_OPTIONS } from "@/data/learnData";

export const CURRICULUM_STAGES: CurriculumStageMeta[] = [
  // Stage 0: Super Beginner
  {
    id: "0-1",
    stageGroup: 0,
    stageGroupLabel: "Stage 0 · 超入門（Webの仕組みと改ざん）",
    levelBadge: "超入門",
    title: "ブラウザとサーバーの会話＆価格改ざんの罠",
    cweCode: "CWE-472",
    summary:
      "ブラウザがサーバーへ送る「注文書（HTTPリクエスト）」の仕組みを専門用語ゼロから理解し、価格パラメータ改ざんを体験・防御する。",
    targetOutcome: "クライアント送信値を信用せず、サーバー側マスタで金額を再計算する設計原則を体得",
    playable: true,
    points: 100,
  },
  {
    id: "0-2",
    stageGroup: 0,
    stageGroupLabel: "Stage 0 · 超入門（Webの仕組みと改ざん）",
    levelBadge: "超入門",
    title: "ログイン状態の正体（Cookieとセッション管理）",
    cweCode: "CWE-384",
    summary:
      "HTTPは本来「毎回初対面」の通信。Cookieという「入場リストバンド」でログイン状態を維持する仕組みと、盗難時の危険性を学ぶ。",
    targetOutcome: "Secure / HttpOnly / SameSite 属性とセッションID再発行の必須要件を理解",
    playable: false,
    points: 100,
  },
  {
    id: "0-3",
    stageGroup: 0,
    stageGroupLabel: "Stage 0 · 超入門（Webの仕組みと改ざん）",
    levelBadge: "超入門",
    title: "エラー画面から漏れる内部情報（スタックトレースと設定露出）",
    cweCode: "CWE-209",
    summary:
      "本番環境に開発用デバッグ画面やDBエラー詳細をそのまま表示してしまうことで、攻撃者に内部構造のヒントを与えてしまう危険を学ぶ。",
    targetOutcome: "ユーザー向け汎用エラー応答とサーバー側構造化ログ出力の分離設計を習得",
    playable: false,
    points: 100,
  },

  // Stage 1: Beginner / AI Coding Frequent Pitfalls
  {
    id: "1-1",
    stageGroup: 1,
    stageGroupLabel: "Stage 1 · 初級（AI開発で頻出する設計ミス）",
    levelBadge: "初級",
    title: "消したはずのボタン（クライアント側バリデーションの限界）",
    cweCode: "CWE-602",
    summary:
      "UI上で非表示・無効化したボタンやフォーム制限が、直接APIリクエストを送るだけで簡単に突破される構造を体験する。",
    targetOutcome: "画面制御はUXであり防御ではないことを理解し、API層での入力・権限検証を徹底",
    playable: false,
    points: 120,
  },
  {
    id: "1-2",
    stageGroup: 1,
    stageGroupLabel: "Stage 1 · 初級（AI開発で頻出する設計ミス）",
    levelBadge: "初級",
    title: "公開コードに置き忘れた秘密鍵と未保護API",
    cweCode: "CWE-798 / CWE-284",
    summary:
      "AI生成コードで多発する NEXT_PUBLIC_ 秘密鍵のフロント露出を解析し、ブラウザに配信されたJSバンドルから全ユーザー情報を取得する経路を塞ぐ。",
    targetOutcome: "秘密鍵のサーバー専用隔離と、管理APIにおけるサーバー側セッション認証を実装",
    playable: true,
    points: 130,
  },
  {
    id: "1-3",
    stageGroup: 1,
    stageGroupLabel: "Stage 1 · 初級（AI開発で頻出する設計ミス）",
    levelBadge: "初級",
    title: "盗み見られる通信（HTTP vs HTTPS と TLS暗号化）",
    cweCode: "CWE-319",
    summary:
      "暗号化されていない通信が公衆Wi-Fiや中継機器で平文閲覧・改ざんされるリスクと、TLS証明書・HSTSの役割を学ぶ。",
    targetOutcome: "常時HTTPS・HSTS・証明書検証の無効化禁止など通信保護の運用基準を習得",
    playable: false,
    points: 120,
  },

  // Stage 2: Intermediate / Core Web Security
  {
    id: "2-1",
    stageGroup: 2,
    stageGroupLabel: "Stage 2 · 中級（Web開発最重要の認可・認証）",
    levelBadge: "中級",
    title: "数字を変えるだけで他人の請求書が見える穴（IDOR）",
    cweCode: "CWE-639",
    summary:
      "認証（ログイン確認）と認可（そのデータを見る資格）の違いを実例で体感し、URLのID変更による他社データ漏洩をサーバー側で遮断する。",
    targetOutcome: "署名検証済みJWTクレームを用いたマルチテナント境界の強制スコープ設計を習得",
    playable: true,
    points: 150,
  },
  {
    id: "2-2",
    stageGroup: 2,
    stageGroupLabel: "Stage 2 · 中級（Web開発最重要の認可・認証）",
    levelBadge: "中級",
    title: "なりすましトークンとセッション乗っ取り（JWT署名検証・HttpOnly属性）",
    cweCode: "CWE-347",
    summary:
      "alg: none 攻撃や localStorage 保存によるトークン窃取のメカニズムを理解し、安全な署名検証とトークン保管戦略を設計する。",
    targetOutcome: "JWTアルゴリズム固定・短命アクセストークン・HttpOnly Cookie運用を設計可能に",
    playable: false,
    points: 150,
  },
  {
    id: "2-3",
    stageGroup: 2,
    stageGroupLabel: "Stage 2 · 中級（Web開発最重要の認可・認証）",
    levelBadge: "中級",
    title: "丸見えデータベースの防止（BaaS / Row Level Security設計）",
    cweCode: "CWE-862",
    summary:
      "Supabase / Firebase 等のBaaS利用時にRLS（行レベルセキュリティ）が無効または緩すぎることで発生する全件漏洩を防ぐ。",
    targetOutcome: "DB層でのRLSポリシー設計と最小権限の原則を実務レベルで適用",
    playable: false,
    points: 160,
  },

  // Stage 3: Advanced / Classic Attacks & Secure Coding
  {
    id: "3-1",
    stageGroup: 3,
    stageGroupLabel: "Stage 3 · 上級（王道攻撃とセキュア実装）",
    levelBadge: "上級",
    title: "ログイン画面を突破するSQLインジェクション",
    cweCode: "CWE-89",
    summary:
      "データベースへの命令文（SQL）にユーザー入力が混ざることで命令の意味が乗っ取られる仕組みを生のSQLログで確認し、プレースホルダで根絶する。",
    targetOutcome: "プリペアドステートメントによる命令とデータの完全分離をあらゆるDB操作で実践",
    playable: true,
    points: 180,
  },
  {
    id: "3-2",
    stageGroup: 3,
    stageGroupLabel: "Stage 3 · 上級（王道攻撃とセキュア実装）",
    levelBadge: "上級",
    title: "他人のブラウザでスクリプトを動かす罠（CWE-79: XSS と CSP）",
    cweCode: "CWE-79",
    summary:
      "投稿内容に埋め込まれたJavaScriptが被害者ブラウザで実行される蓄積型・反射型XSSと、出力エスケープおよびCSPによる多層防御を学ぶ。",
    targetOutcome: "コンテキスト別エスケープ、dangerouslySetInnerHTML禁止、厳格なCSP設計を習得",
    playable: false,
    points: 180,
  },
  {
    id: "3-3",
    stageGroup: 3,
    stageGroupLabel: "Stage 3 · 上級（王道攻撃とセキュア実装）",
    levelBadge: "上級",
    title: "サーバー内部を覗かせる罠（CWE-918: SSRF と CORS設定）",
    cweCode: "CWE-918",
    summary:
      "URLプレビューやWebhook機能経由でAWSメタデータ（169.254.169.254）へアクセスさせるSSRFと、危険なCORS設定の修正を学ぶ。",
    targetOutcome: "アウトバウンドIP検証・IMDSv2強制・オリジン厳格許可のインフラ防御を習得",
    playable: false,
    points: 180,
  },

  // Stage 4: Production SOC / Forensics / CSIRT
  {
    id: "4-1",
    stageGroup: 4,
    stageGroupLabel: "Stage 4 · 実務（SOC・フォレンジック・CSIRT）",
    levelBadge: "実務",
    title: "アクセスログから侵入経路を特定せよ（フォレンジック入門）",
    cweCode: "MITRE T1190",
    summary:
      "数万行のNginx/ALBアクセスログから偵察スキャン・権限回避・大容量持ち出しのタイムラインを復元する調査手法を学ぶ。",
    targetOutcome: "ログフィルタと異常指標（ステータス遷移・レスポンス容量）から侵入経路を特定",
    playable: false,
    points: 200,
  },
  {
    id: "4-2",
    stageGroup: 4,
    stageGroupLabel: "Stage 4 · 実務（SOC・フォレンジック・CSIRT）",
    levelBadge: "実務",
    title: "パケット解析で異常通信を見抜く（Wireshark / PCAP基礎）",
    cweCode: "MITRE T1071",
    summary:
      "PCAPキャプチャからTCPストリーム・偽装HTTPヘッダ・不審なペイロードを追跡し、ログに残らない証拠を抽出する。",
    targetOutcome: "Wireshark / tshark を用いたHTTP/DNS通信解析と流出データ特定を実務遂行",
    playable: false,
    points: 200,
  },
  {
    id: "4-3",
    stageGroup: 4,
    stageGroupLabel: "Stage 4 · 実務（SOC・フォレンジック・CSIRT）",
    levelBadge: "実務",
    title: "総合演習：深夜のアラート対応（CSIRTインシデントレスポンスと報告書作成）",
    cweCode: "CSIRT / IR",
    summary:
      "初動トリアージ・封じ込め判断・影響範囲算定・経営層および顧客向けCSIRT報告書作成までを一貫して行う総合実戦演習。",
    targetOutcome: "企業CSIRT/SOCエンジニアとして初動封じ込めと再発防止報告書を自律作成可能に",
    playable: false,
    points: 250,
  },
];

// ============================================================
// STAGE 0-1: Price Tampering (CWE-472)
// ============================================================
export const STAGE_01_DATA = {
  planName: "AcmeCloud Pro プラン（月額）",
  officialPriceJpy: 9800,
  defaultPayload: `{\n  "planId": "pro_monthly",\n  "planName": "AcmeCloud Pro (Monthly)",\n  "amount": 9800,\n  "currency": "JPY"\n}`,
  tamperedSamplePayload: `{\n  "planId": "pro_monthly",\n  "planName": "AcmeCloud Pro (Monthly)",\n  "amount": 100,\n  "currency": "JPY"\n}`,
  beginnerGuide: {
    analogyTitle: "日常の例え: 「お店への注文書（HTTPリクエスト）」を途中で書き換える",
    analogyBody:
      "Webブラウザからサーバーへ送る通信（HTTPリクエスト）は、レストランで店員に渡す「注文書」のようなものです。普段は画面の『購入ボタン』を押すとブラウザが自動で金額（9,800円）を記入して送りますが、送信する直前の注文書は誰でも自分の手元で書き換えることができます。もし厨房（サーバー）が「メニュー表の正規価格」を確認せず、注文書に書かれた『100円』をそのまま信じて会計してしまうと、正規価格9,800円のサービスが100円で買えてしまいます。",
    domVsHttpNote:
      "ブラウザの開発者ツールで画面上の文字を「100円」に書き換えるだけでは自分の画面が変わるだけですが、サーバーへ送信するHTTPリクエストのJSONパラメータ（amount）を改ざんすると、実際の決済処理そのものが不正な金額で実行されてしまいます。",
    businessImpact:
      "ECサイトやSaaS課金で直接的な売上損失・不正利用が発生するほか、決済代行会社（Stripe等）との監査不適合やサービス停止につながります。",
  },
  patchOptions: [
    {
      id: "A",
      title: "Option A: フロントエンドの金額表示に disabled 属性を追加する",
      summary: "HTMLの入力欄を読み取り専用にしてユーザーが編集できないようにする",
      filePath: "src/components/CheckoutForm.tsx",
      isCorrect: false,
      diffLines: [
        { type: "context", lineNoOld: 22, lineNoNew: 22, content: "export function CheckoutForm({ plan }: Props) {" },
        { type: "remove", lineNoOld: 23, content: '  return <input type="hidden" name="amount" value={plan.price} />;' },
        { type: "add", lineNoNew: 23, content: '  return <input type="number" name="amount" value={plan.price} readOnly disabled />;' },
        { type: "context", lineNoOld: 24, lineNoNew: 24, content: "}" },
      ],
      reviewFeedback:
        "不採用: HTMLの disabled / readOnly はブラウザ画面上の制約にすぎません。攻撃者は curl や開発者ツール、プロキシを使って直接 API に amount: 100 のJSONを送信できるため、金額改ざんは一切防げません。",
    },
    {
      id: "B",
      title: "Option B: クライアント送信の amount を無視し、サーバー側の正規料金マスタから金額を決定",
      summary: "planId のみを受け取り、サーバー内の PLAN_CATALOG から正規価格を取得して決済を作成する",
      filePath: "src/app/api/checkout/route.ts",
      isCorrect: true,
      diffLines: [
        { type: "context", lineNoOld: 8, lineNoNew: 8, content: "export async function POST(req: NextRequest) {" },
        { type: "remove", lineNoOld: 9, content: "  const { planId, amount } = await req.json();" },
        { type: "add", lineNoNew: 9, content: "  const { planId } = await req.json();" },
        { type: "add", lineNoNew: 10, content: "  const plan = PLAN_CATALOG[planId];" },
        { type: "add", lineNoNew: 11, content: "  if (!plan) return NextResponse.json({ error: 'INVALID_PLAN' }, { status: 400 });" },
        { type: "add", lineNoNew: 12, content: "  const authoritativeAmount = plan.priceJpy; // Server-side source of truth" },
        { type: "remove", lineNoOld: 10, content: "  const charge = await billing.charge({ planId, amount });" },
        { type: "add", lineNoNew: 13, content: "  const charge = await billing.charge({ planId, amount: authoritativeAmount });" },
        { type: "context", lineNoOld: 11, lineNoNew: 14, content: "  return NextResponse.json({ status: 'PAID', amount: charge.amount });" },
        { type: "context", lineNoOld: 12, lineNoNew: 15, content: "}" },
      ],
      reviewFeedback:
        "検証合格: クライアントから送られてくる金額パラメータを一切信用せず、サーバー側で管理する料金表（PLAN_CATALOG）から正規価格を算出しています。通信の途中でどれだけ amount を書き換えても決済金額は常に ¥9,800 で安全に処理されます。",
    },
    {
      id: "C",
      title: "Option C: 送信された amount が 0 より大きいことだけを検証する",
      summary: "マイナス金額や0円決済だけをエラーにして弾く",
      filePath: "src/app/api/checkout/route.ts",
      isCorrect: false,
      diffLines: [
        { type: "context", lineNoOld: 8, lineNoNew: 8, content: "export async function POST(req: NextRequest) {" },
        { type: "context", lineNoOld: 9, lineNoNew: 9, content: "  const { planId, amount } = await req.json();" },
        { type: "add", lineNoNew: 10, content: "  if (typeof amount !== 'number' || amount <= 0) {" },
        { type: "add", lineNoNew: 11, content: "    return NextResponse.json({ error: 'INVALID_AMOUNT' }, { status: 400 });" },
        { type: "add", lineNoNew: 12, content: "  }" },
        { type: "context", lineNoOld: 10, lineNoNew: 13, content: "  const charge = await billing.charge({ planId, amount });" },
        { type: "context", lineNoOld: 11, lineNoNew: 14, content: "  return NextResponse.json({ status: 'PAID', amount: charge.amount });" },
        { type: "context", lineNoOld: 12, lineNoNew: 15, content: "}" },
      ],
      reviewFeedback:
        "不採用: amount > 0 の検証だけでは、amount: 1 や amount: 100 といった極端な安値への改ざんがそのまま通過してしまいます。金額そのものをサーバー側のマスタデータから決定する必要があります。",
    },
  ] as PatchOption[],
  digest: {
    stageId: "0-1",
    labId: "LAB-BAS-001",
    cweCode: "CWE-472",
    cweName: "External Control of Assumed-Immutable Web Parameter (価格改ざん)",
    owaspRef: "OWASP API6:2023 — Unrestricted Access to Sensitive Business Flows",
    ogTitle: "Price Tampering",
    summary:
      "クライアント（ブラウザ）から送信された決済金額 amount をそのまま信用して課金処理を実行してしまう設計不備。HTTPリクエストは送信者が自由に書き換え可能。",
    impactScope:
      "有料プランやEC商品を1円〜100円などの任意価格で不正購入され、直接的な金銭損失と売上データの不整合が発生する。",
    remediationRule:
      "クライアントからは商品ID（planId / sku）のみを受け取り、価格・割引・税額は必ずサーバー側の正規マスタ（DB・Stripe Price ID等）から再計算する。",
    uniqueSeed: "seed_8821_s01",
    shareText: `SecVerify Stage 0-1 (CWE-472: 価格改ざんの罠) をクリアしました。\nブラウザから送られる注文JSON（amount: 9800 -> 100）の改ざんを再現し、サーバー側マスタで正規価格を再計算する修正まで検証完了。\n#SecVerify #WebSecurity #CWE472`,
    cursorRuleTitle: "Server-Side Price & Business Logic Authority (Anti-Tampering)",
    cursorRuleStack: "Next.js / TypeScript / Stripe Checkout",
    cursorRuleMarkdown: `## Security Rule: CWE-472 (Never Trust Client-Supplied Prices or Totals)
- NEVER accept \`amount\`, \`price\`, \`discount\`, \`role\`, or \`isAdmin\` directly from \`req.body\` or \`req.query\` for billing or authorization decisions.
- ALWAYS accept only opaque resource identifiers (e.g., \`planId\`, \`sku\`, \`quantity\`) from the client and look up authoritative prices from the server-side database or Stripe Price IDs.
- Validate quantities as positive integers within business bounds on the server before invoking payment APIs.`,
  } as StageDigestCarte,
};

// ============================================================
// STAGE 1-2: Exposed Secret Key in Client Bundle (CWE-798 / CWE-284)
// ============================================================
export const STAGE_12_DATA = {
  leakedApiKey: "sk_live_acme_9941_exposed_key",
  clientBundleCode: `// _next/static/chunks/app/admin/dashboard-84f1c2.js (Minified Client Bundle)
// ブラウザがページ表示時に自動でダウンロードする公開JSファイル
"use strict";
const API_BASE = "https://admin.acmecorp-ai.internal";
// AIが生成したコードに NEXT_PUBLIC_ プレフィックスを付けたためビルド時に平文埋め込みされた
const ADMIN_API_KEY = "sk_live_acme_9941_exposed_key";

export async function fetchAllUsers() {
  return fetch(\`\${API_BASE}/api/admin/users\`, {
    headers: { "x-admin-api-key": ADMIN_API_KEY }
  }).then((r) => r.json());
}`,
  leakedUsers: [
    { id: "usr_001", name: "佐藤 健一", email: "k.sato@enterprise-client.jp", role: "org_owner", plan: "Enterprise" },
    { id: "usr_002", name: "鈴木 美咲", email: "m.suzuki@fintech-corp.co.jp", role: "billing_admin", plan: "Enterprise" },
    { id: "usr_003", name: "高橋 誠", email: "m.takahashi@medical-cloud.jp", role: "security_lead", plan: "Business" },
    { id: "usr_004", name: "伊藤 結衣", email: "y.ito@global-retail.co.jp", role: "org_owner", plan: "Enterprise" },
    { id: "usr_005", name: "渡辺 翔太", email: "s.watanabe@dev-studio.io", role: "member", plan: "Pro" },
  ],
  beginnerGuide: {
    analogyTitle: "日常の例え: 「金庫の暗証番号」を玄関のチラシに印刷して配っている状態",
    analogyBody:
      "Next.js や Vite で作るWebアプリのフロントエンド（Reactの画面コード）は、サイトを開いた人のパソコンやスマホに丸ごとダウンロードされて動きます。そのため `.env` に書いた秘密鍵でも、`NEXT_PUBLIC_` を付けて画面側から参照すると、ビルド時にJavaScriptファイルの中へ平文で貼り付けられてしまいます。ログインしていない部外者でも、ブラウザの開発者ツールでJSファイルを開くだけで秘密鍵を数秒で拾い出せます。",
    aiPitfallNote:
      "Cursor や v0 などのAIツールに「管理画面からユーザー一覧APIを呼ぶコードを書いて」と頼むと、手軽さを優先して `NEXT_PUBLIC_ADMIN_API_KEY` を生成してしまうケースが非常に多く報告されています。",
    businessImpact:
      "露出した管理APIキーやサービスロールキー（例: Supabase service_role / Stripe Secret Key）を悪用されると、全顧客の個人情報抜き取りやDB破壊・不正課金が一瞬で発生します。",
  },
  patchOptions: [
    {
      id: "A",
      title: "Option A: NEXT_PUBLIC_ADMIN_API_KEY を Base64 エンコードして目立たなくする",
      summary: "atob() でデコードしてヘッダに載せることで文字列検索で見つかりにくくする",
      filePath: "src/components/UserDirectory.tsx",
      isCorrect: false,
      diffLines: [
        { type: "context", lineNoOld: 4, lineNoNew: 4, content: "export async function fetchAllUsers() {" },
        { type: "remove", lineNoOld: 5, content: "  const key = process.env.NEXT_PUBLIC_ADMIN_API_KEY!;" },
        { type: "add", lineNoNew: 5, content: "  const key = atob(process.env.NEXT_PUBLIC_ADMIN_KEY_B64!);" },
        { type: "context", lineNoOld: 6, lineNoNew: 6, content: "  return fetch('/api/admin/users', { headers: { 'x-admin-api-key': key } });" },
        { type: "context", lineNoOld: 7, lineNoNew: 7, content: "}" },
      ],
      reviewFeedback:
        "不採用: Base64 は暗号化ではなく単なる文字変換です。攻撃者は1秒でデコードでき、さらにネットワークタブを見れば送信された生ヘッダがそのまま表示されるため保護になりません。",
    },
    {
      id: "B",
      title: "Option B: フロントから秘密鍵を完全削除し、API側でサーバーセッションと管理者ロールを検証",
      summary: "秘密鍵をクライアントに渡さず、HttpOnlyセッションCookie経由でサーバー側認可を行う",
      filePath: "src/app/api/admin/users/route.ts",
      isCorrect: true,
      diffLines: [
        { type: "context", lineNoOld: 3, lineNoNew: 3, content: "export async function GET() {" },
        { type: "remove", lineNoOld: 4, content: "  if (req.headers.get('x-admin-api-key') !== process.env.NEXT_PUBLIC_ADMIN_API_KEY) {" },
        { type: "add", lineNoNew: 4, content: "  const session = await getServerSession();" },
        { type: "add", lineNoNew: 5, content: "  if (!session || session.user.role !== 'super_admin') {" },
        { type: "context", lineNoOld: 5, lineNoNew: 6, content: "    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });" },
        { type: "context", lineNoOld: 6, lineNoNew: 7, content: "  }" },
        { type: "add", lineNoNew: 8, content: "  // Server-only secret (no NEXT_PUBLIC_ prefix) stays exclusively on backend" },
        { type: "context", lineNoOld: 7, lineNoNew: 9, content: "  const users = await db.users.findMany({ select: { id: true, email: true, role: true } });" },
        { type: "context", lineNoOld: 8, lineNoNew: 10, content: "  return NextResponse.json({ users });" },
        { type: "context", lineNoOld: 9, lineNoNew: 11, content: "}" },
      ],
      reviewFeedback:
        "検証合格: ブラウザへ配信されるクライアントコードから秘密鍵を完全に排除し、APIルート側でサーバー検証済みセッション（role === 'super_admin'）を確認する正しい構成です。漏洩した古いキーは直ちに失効・ローテーションします。",
    },
    {
      id: "C",
      title: "Option C: Referer ヘッダが自社ドメインであることを確認して秘密鍵をそのまま使う",
      summary: "自社管理画面からのリクエストのみ許可するチェックを追加する",
      filePath: "src/app/api/admin/users/route.ts",
      isCorrect: false,
      diffLines: [
        { type: "context", lineNoOld: 3, lineNoNew: 3, content: "export async function GET(req: NextRequest) {" },
        { type: "add", lineNoNew: 4, content: "  if (!req.headers.get('referer')?.startsWith('https://admin.acmecorp-ai.internal')) {" },
        { type: "add", lineNoNew: 5, content: "    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });" },
        { type: "add", lineNoNew: 6, content: "  }" },
        { type: "context", lineNoOld: 4, lineNoNew: 7, content: "  if (req.headers.get('x-admin-api-key') !== process.env.NEXT_PUBLIC_ADMIN_API_KEY) {" },
        { type: "context", lineNoOld: 5, lineNoNew: 8, content: "    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });" },
        { type: "context", lineNoOld: 6, lineNoNew: 9, content: "  }" },
      ],
      reviewFeedback:
        "不採用: Referer ヘッダは curl -H 'Referer: https://admin.acmecorp-ai.internal' のように攻撃者が自由に偽装できるため、露出した秘密鍵の保護にはなりません。",
    },
  ] as PatchOption[],
  digest: {
    stageId: "1-2",
    labId: "LAB-AI-002",
    cweCode: "CWE-798",
    cweName: "Use of Hard-coded / Client-Exposed Credentials (秘密鍵の公開露出)",
    owaspRef: "OWASP A07:2021 — Identification & Authentication Failures",
    ogTitle: "Exposed Secret Key",
    summary:
      "NEXT_PUBLIC_ プレフィックス付きの環境変数やハードコードにより、管理用APIキーがクライアントJSバンドルに埋め込まれ誰でも取得可能になっていた不備。",
    impactScope:
      "未認証の外部攻撃者がJSソースから鍵を抽出し、全顧客メールアドレス・ロール一覧の不正取得や管理操作を実行可能。",
    remediationRule:
      "秘密鍵・特権キーはフロントエンドから完全に排除してサーバー専用環境変数（プレフィックスなし）へ隔離し、ブラウザからの管理APIはサーバー検証済みセッション＋RBACで認可する。",
    uniqueSeed: "seed_8821_s12",
    shareText: `SecVerify Stage 1-2 (CWE-798 / CWE-284: 公開コードの秘密鍵露出) をクリアしました。\nAI生成コードに紛れ込んだ NEXT_PUBLIC_ 管理キーをClient Bundleから特定し、サーバー側セッション認証へ移行する修正を検証完了。\n#SecVerify #AISecurity #CWE798`,
    cursorRuleTitle: "Zero Client-Side Secrets (Ban NEXT_PUBLIC_ Privileged Keys)",
    cursorRuleStack: "Next.js / Vite / React / Server Actions",
    cursorRuleMarkdown: `## Security Rule: CWE-798 / CWE-284 (No Secrets in Client Bundles)
- NEVER expose secret keys, admin API keys, database URLs, or service-role tokens via \`NEXT_PUBLIC_*\`, \`VITE_*\`, or client component bundles.
- Keep all privileged credentials strictly in server-only environment variables accessed exclusively inside Route Handlers, Server Actions, or Server Components.
- Protect every \`/api/admin/*\` endpoint with server-verified user session and explicit role authorization (\`session.user.role === 'admin'\`), never a static shared key sent from the browser.`,
  } as StageDigestCarte,
};

// ============================================================
// STAGE 2-1: IDOR (CWE-639) — Enriched with beginner analogy
// ============================================================
export const STAGE_21_DATA = {
  beginnerGuide: {
    analogyTitle: "日常の例え: 「本人確認（認証）」だけで「どの部屋の鍵か（認可）」を確認しないホテル",
    analogyBody:
      "ホテルのフロントで『宿泊者リストに名前があるか確認する』のが【認証（ログイン）】です。一方、『そのお客さんが本当に1041号室の契約者か確認してから鍵を渡す』のが【認可（アクセス制御）】です。今回の請求書APIはログイン済みか（認証）だけを見て、URLの番号を 1042 から 1041 に変えただけで他社の請求書（他人の部屋の鍵）を渡してしまっています。",
    businessImpact:
      "顧客の請求明細・法人番号・銀行口座情報・NDA割引条件が連番で全件抜き取られ、個人情報保護法に基づく漏洩報告義務・損害賠償・大口顧客の解約につながります。",
  },
  patchOptions: IDOR_PATCH_OPTIONS,
  digest: {
    stageId: "2-1",
    labId: CWE639_DIGEST_CARD.labId,
    cweCode: CWE639_DIGEST_CARD.cweCode,
    cweName: CWE639_DIGEST_CARD.cweName,
    owaspRef: CWE639_DIGEST_CARD.owaspRef,
    ogTitle: "IDOR / BOLA",
    summary: CWE639_DIGEST_CARD.summary,
    impactScope: CWE639_DIGEST_CARD.impactScope,
    remediationRule: CWE639_DIGEST_CARD.remediationRule,
    uniqueSeed: CWE639_DIGEST_CARD.uniqueSeed,
    shareText: CWE639_DIGEST_CARD.shareText,
    cursorRuleTitle: "Object-Level Authorization / Anti-IDOR Tenant Scoping",
    cursorRuleStack: "TypeScript / Express / Prisma",
    cursorRuleMarkdown: CWE639_DIGEST_CARD.cursorRuleMarkdown,
  } as StageDigestCarte,
};

// ============================================================
// STAGE 3-1: SQL Injection Login Bypass (CWE-89)
// ============================================================
export const STAGE_31_DATA = {
  samplePayload: `' OR 1=1 --`,
  beginnerGuide: {
    analogyTitle: "日常の例え: 「検索メモ」の途中に『または全部出して』と命令を紛れ込ませる",
    analogyBody:
      "Webアプリはログイン時、データベースに向かって『メールアドレスが 〇〇 で、パスワードが △△ のユーザーを探して』という命令文（SQL）を組み立てて送ります。もし入力された文字をそのまま文章につなぎ合わせると、攻撃者が入力した `' OR 1=1 --` の先頭の `'` が「メールアドレスの文字データはここで終わり」という閉じカッコの役割を果たし、続く `OR 1=1`（常に真になる条件）と `--`（それ以降のパスワード照合をコメントとして無効化）が「命令の一部」として解釈され、パスワードなしで管理者ログインを突破されてしまいます。",
    businessImpact:
      "認証バイパスによる管理者アカウント乗っ取りにとどまらず、全顧客テーブルの抜き取り、データ改ざん・削除、さらにはOSコマンド実行まで発展しうる最も危険度の高い脆弱性の一つです。",
  },
  patchOptions: [
    {
      id: "A",
      title: "Option A: 入力文字列から '--' だけを単純に置換削除する",
      summary: "email.replace('--', '') をかけてコメント記号を除去する",
      filePath: "src/app/api/auth/login/route.ts",
      isCorrect: false,
      diffLines: [
        { type: "context", lineNoOld: 6, lineNoNew: 6, content: "export async function POST(req: NextRequest) {" },
        { type: "context", lineNoOld: 7, lineNoNew: 7, content: "  const { email, password } = await req.json();" },
        { type: "add", lineNoNew: 8, content: "  const safeEmail = email.replaceAll('--', '');" },
        { type: "remove", lineNoOld: 8, content: "  const sql = `SELECT * FROM users WHERE email = '${email}' AND password_hash = '${hash(password)}'`;" },
        { type: "add", lineNoNew: 9, content: "  const sql = `SELECT * FROM users WHERE email = '${safeEmail}' AND password_hash = '${hash(password)}'`;" },
        { type: "context", lineNoOld: 9, lineNoNew: 10, content: "  const rows = await db.rawQuery(sql);" },
      ],
      reviewFeedback:
        "不採用: ブラックリスト方式の文字列置換は容易に回避されます（例: `' OR 1=1 OR 'a'='a` は `--` を一切使わず、末尾のクォートを元のSQLの閉じクォートと噛み合わせることでパスワード条件ごと真にしてしまいます）。命令文とデータ値を構造的に分離するプレースホルダが必須です。",
    },
    {
      id: "B",
      title: "Option B: プレースホルダ（プリペアドステートメント）＋ bcrypt パスワード検証へ移行",
      summary: "SQL文にパラメータを埋め込まず $1 バインドでユーザーを検索し、ハッシュを定数時間比較する",
      filePath: "src/app/api/auth/login/route.ts",
      isCorrect: true,
      diffLines: [
        { type: "context", lineNoOld: 6, lineNoNew: 6, content: "export async function POST(req: NextRequest) {" },
        { type: "context", lineNoOld: 7, lineNoNew: 7, content: "  const { email, password } = await req.json();" },
        { type: "remove", lineNoOld: 8, content: "  const sql = `SELECT * FROM users WHERE email = '${email}' AND password_hash = '${hash(password)}'`;" },
        { type: "remove", lineNoOld: 9, content: "  const rows = await db.rawQuery(sql);" },
        { type: "add", lineNoNew: 8, content: "  const rows = await db.query(" },
        { type: "add", lineNoNew: 9, content: "    'SELECT id, email, role, password_hash FROM users WHERE email = $1 LIMIT 1'," },
        { type: "add", lineNoNew: 10, content: "    [email]" },
        { type: "add", lineNoNew: 11, content: "  );" },
        { type: "add", lineNoNew: 12, content: "  const user = rows[0];" },
        { type: "add", lineNoNew: 13, content: "  if (!user || !(await bcrypt.compare(password, user.password_hash))) {" },
        { type: "add", lineNoNew: 14, content: "    return NextResponse.json({ error: 'INVALID_CREDENTIALS' }, { status: 401 });" },
        { type: "add", lineNoNew: 15, content: "  }" },
      ],
      reviewFeedback:
        "検証合格: プレースホルダ（$1）を使うことで、入力値 `' OR 1=1 --` はSQLの構文ではなく「ただの文字列値」として安全に処理されます。さらにパスワード照合を bcrypt.compare で行うことで認証設計としても実務基準を満たします。",
    },
    {
      id: "C",
      title: "Option C: フロントエンドの <input type=\"email\"> に pattern 属性を追加する",
      summary: "ブラウザ側で記号を含むメールアドレスの送信をブロックする",
      filePath: "src/components/AdminLoginForm.tsx",
      isCorrect: false,
      diffLines: [
        { type: "context", lineNoOld: 14, lineNoNew: 14, content: "<input" },
        { type: "context", lineNoOld: 15, lineNoNew: 15, content: '  type="email"' },
        { type: "add", lineNoNew: 16, content: '  pattern="^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$"' },
        { type: "context", lineNoOld: 16, lineNoNew: 17, content: "  required" },
        { type: "context", lineNoOld: 17, lineNoNew: 18, content: "/>" },
      ],
      reviewFeedback:
        "不採用: ブラウザの入力チェックは攻撃者が直接APIへPOSTリクエストを送るだけで完全に素通りされます。SQLインジェクション対策は必ずサーバー側のクエリ実行層（プレースホルダ）で行います。",
    },
  ] as PatchOption[],
  digest: {
    stageId: "3-1",
    labId: "LAB-SQL-001",
    cweCode: "CWE-89",
    cweName: "SQL Injection (認証バイパスおよびデータベース不正操作)",
    owaspRef: "OWASP A03:2021 — Injection",
    ogTitle: "SQL Injection",
    summary:
      "ユーザー入力（email）を文字列連結でSQL命令文に組み込んだことで、`' OR 1=1 --` の入力によりWHERE条件が常に真になり、パスワード照合がコメントアウトで無効化される脆弱性。",
    impactScope:
      "パスワードなしでの管理者ログイン突破、データベース内の全機密テーブル抽出・改ざん・削除（CVSS v3.1 相当: 9.8 Critical）。",
    remediationRule:
      "すべてのDBクエリでプレースホルダ（プリペアドステートメント / ORMのパラメータバインド）を使用し、SQL構文とユーザー入力値を構造的に分離する。",
    uniqueSeed: "seed_8821_s31",
    shareText: `SecVerify Stage 3-1 (CWE-89: SQLインジェクション) をクリアしました。\nログイン画面での認証バイパス（' OR 1=1 --）と生SQLの乗っ取り構造を検証し、プレースホルダ＋bcrypt照合への修正を完了。\n#SecVerify #SQLInjection #CWE89`,
    cursorRuleTitle: "Strict Parameterized Queries & Prepared Statements (Anti-SQLi)",
    cursorRuleStack: "PostgreSQL / Prisma / Node.js / TypeScript",
    cursorRuleMarkdown: `## Security Rule: CWE-89 (Strict Prepared Statements / Zero SQL String Concatenation)
- NEVER construct SQL queries using template literal interpolation (\`\${userInput}\`) or string concatenation (\`+\`).
- ALWAYS use parameterized queries (\`$1, $2\` bind parameters), ORM query builders, or tagged \`Prisma.sql\` templates so user input is strictly treated as data, never SQL syntax.
- For login flows, query the user record by parameterized email/identifier only, then verify the password hash in application code using a constant-time adaptive hash (\`bcrypt.compare\` or \`argon2.verify\`).`,
  } as StageDigestCarte,
};

export const STAGE_DIGEST_MAP: Record<PlayableStageId, StageDigestCarte> = {
  "0-1": STAGE_01_DATA.digest,
  "1-2": STAGE_12_DATA.digest,
  "2-1": STAGE_21_DATA.digest,
  "3-1": STAGE_31_DATA.digest,
};

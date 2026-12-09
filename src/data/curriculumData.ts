import {
  CurriculumStageMeta,
  PatchOption,
  PlayableStageId,
  StageDigestCarte,
  StageLabGuide,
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

/**
 * 3択の並び順を問題ごとに固定で入れ替える（正解が毎回同じ位置にならないように）。
 * 表示上の記号（A/B/C）は並べ替え後の位置で振り直し、タイトルの「Option X:」接頭辞は外す。
 */
function arrangeOptions(options: PatchOption[], order: PatchOption["id"][]): PatchOption[] {
  const letters: PatchOption["id"][] = ["A", "B", "C"];
  return order.map((id, i) => {
    const o = options.find((x) => x.id === id);
    if (!o) throw new Error(`patch option ${id} not found`);
    return { ...o, id: letters[i], title: o.title.replace(/^Option [ABC]:\s*/, "") };
  });
}

// ============================================================
// STAGE 0-1: Price Tampering (CWE-472)
// ============================================================
export const STAGE_01_DATA = {
  planName: "AcmeCloud Pro プラン（月額）",
  officialPriceJpy: 9800,
  defaultPayload: `{\n  "planId": "pro_monthly",\n  "quantity": 1,\n  "amount": 9800,\n  "currency": "JPY"\n}`,
  tamperedSamplePayload: `{\n  "planId": "pro_monthly",\n  "quantity": 1,\n  "amount": 100,\n  "currency": "JPY"\n}`,
  guide: {
    brief: [
      "AcmeCloud Pro プラン（月額 ¥9,800）の決済APIに、価格を改ざんできる欠陥があります。",
      "ブラウザからサーバーへ送られる注文データを調べ、正規価格より安い金額で決済を通してください。",
    ],
    hints: [
      {
        label: "着眼点",
        body: "画面に表示された価格ではなく、ブラウザがサーバーへ送る「注文データ（JSON）」に注目しましょう。サーバーは受け取った値をそのまま信じていないでしょうか？",
      },
      {
        label: "調査手順",
        body: "リクエストの JSON から金額を表す項目を探し、数値を正規価格より小さくしてから「注文リクエストを送信」を押します。応答の請求額が変わるか確認しましょう。",
      },
      {
        label: "入力例",
        body: '"amount": 9800 を "amount": 100 に書き換えて送信します。',
      },
    ],
    successCriteria: "正規価格より安い請求額で決済が通れば再現成功です。",
    practiceSteps: [
      "クライアントから受け取るのはプランや商品の識別子と数量だけにし、金額・割引・税額はサーバー側で算出する。Stripe Checkout なら Price ID と quantity だけを渡し、金額は Stripe 側の価格マスタに任せる。",
      "リクエストは zod などのスキーマで検証する。planId は列挙型（z.enum）、quantity は上限付きの整数にし、スキーマに無いキー（amount など）は破棄する。",
      "価格表は Map か Object.hasOwn で引き、__proto__ や constructor のような想定外のキーでオブジェクトの既定プロパティを拾わないようにする。",
      "支払い完了は Webhook（checkout.session.completed など）で受け取り、サーバー側で金額と商品を再照合してから利用権限を付与する。",
      "極端に安い決済や数量の急増を監視し、アラートを出す。",
    ],
    ruleSlug: "cwe-472-server-side-pricing",
    ruleGlobs: "**/api/**/*.{ts,js}, **/checkout/**, **/billing/**",
  } as StageLabGuide,
  beginnerGuide: {
    analogyTitle: "日常の例え: 「お店への注文書（HTTPリクエスト）」を途中で書き換える",
    analogyBody:
      "Webブラウザからサーバーへ送る通信（HTTPリクエスト）は、レストランで店員に渡す「注文書」のようなものです。普段は画面の『購入ボタン』を押すとブラウザが自動で金額（9,800円）を記入して送りますが、送信する直前の注文書は誰でも自分の手元で書き換えることができます。もし厨房（サーバー）が「メニュー表の正規価格」を確認せず、注文書に書かれた『100円』をそのまま信じて会計してしまうと、正規価格9,800円のサービスが100円で買えてしまいます。",
    domVsHttpNote:
      "ブラウザの開発者ツールで画面上の文字を「100円」に書き換えるだけでは自分の画面が変わるだけですが、サーバーへ送信するHTTPリクエストのJSONパラメータ（amount）を改ざんすると、実際の決済処理そのものが不正な金額で実行されてしまいます。",
    businessImpact:
      "ECサイトやSaaS課金で直接的な売上損失・不正利用が発生するほか、決済代行会社（Stripe等）との監査不適合やサービス停止につながります。",
  },
  patchOptions: arrangeOptions([
    {
      id: "A",
      title: "決済フォームの金額欄を編集不可にし、送信前に表示価格との一致をブラウザで確認",
      summary: "金額欄を readOnly にし、送信直前に表示中の価格と送る amount が一致しなければリクエストを止める",
      filePath: "src/components/CheckoutForm.tsx",
      isCorrect: false,
      diffLines: [
        { type: "context", lineNoOld: 20, lineNoNew: 20, content: "export function CheckoutForm({ plan }: Props) {" },
        { type: "remove", lineNoOld: 21, content: "  return <input type=\"hidden\" name=\"amount\" value={plan.priceJpy} />;" },
        { type: "add", lineNoNew: 21, content: "  const [amount] = useState(plan.priceJpy); // 表示価格を初期値として固定" },
        { type: "add", lineNoNew: 22, content: "  const handleSubmit = async (e: React.FormEvent) => {" },
        { type: "add", lineNoNew: 23, content: "    e.preventDefault();" },
        { type: "add", lineNoNew: 24, content: "    // 表示価格と送信金額が一致しない場合は送信しない（改ざん検知）" },
        { type: "add", lineNoNew: 25, content: "    if (amount !== plan.priceJpy) return setError('金額が不正です');" },
        { type: "add", lineNoNew: 26, content: "    await fetch('/api/checkout', {" },
        { type: "add", lineNoNew: 27, content: "      method: 'POST'," },
        { type: "add", lineNoNew: 28, content: "      body: JSON.stringify({ planId: plan.id, quantity: 1, amount })," },
        { type: "add", lineNoNew: 29, content: "    });" },
        { type: "add", lineNoNew: 30, content: "  };" },
        { type: "add", lineNoNew: 31, content: "  // 金額欄は readOnly + disabled にして利用者が編集できないようにする" },
        { type: "add", lineNoNew: 32, content: "  return <input type=\"number\" name=\"amount\" value={amount} readOnly disabled />;" },
        { type: "context", lineNoOld: 22, lineNoNew: 33, content: "}" },
      ],
      reviewFeedback:
        "不正解: 入力欄の readOnly / disabled も送信前の一致チェックも、すべて利用者のブラウザの中で動く処理です。攻撃者は curl・開発者ツール・プロキシから、このフォームを経由せずに API へ直接 amount: 100 の JSON を送れるため、金額改ざんは防げません。サーバーが amount を受け取って使う限り、穴は残ります。",
    },
    {
      id: "B",
      title: "クライアントが送る amount を受け取らず、サーバー側の料金表から金額を算出する",
      summary: "planId と quantity だけをスキーマで検証して受け取り、料金表の単価 × 数量で請求額を決める",
      filePath: "src/app/api/checkout/route.ts",
      isCorrect: true,
      diffLines: [
        { type: "add", lineNoNew: 6, content: "const CheckoutSchema = z.object({" },
        { type: "add", lineNoNew: 7, content: "  planId: z.enum(['pro_monthly', 'team_monthly'])," },
        { type: "add", lineNoNew: 8, content: "  quantity: z.number().int().min(1).max(50).default(1)," },
        { type: "add", lineNoNew: 9, content: "}); // amount など定義外のキーは parse 時に取り除かれる" },
        { type: "context", lineNoOld: 8, lineNoNew: 10, content: "export async function POST(req: NextRequest) {" },
        { type: "remove", lineNoOld: 9, content: "  const { planId, amount } = await req.json();" },
        { type: "add", lineNoNew: 11, content: "  const parsed = CheckoutSchema.safeParse(await req.json());" },
        { type: "add", lineNoNew: 12, content: "  if (!parsed.success) return NextResponse.json({ error: 'INVALID_REQUEST' }, { status: 400 });" },
        { type: "add", lineNoNew: 13, content: "  const { planId, quantity } = parsed.data;" },
        { type: "add", lineNoNew: 14, content: "  const plan = PLAN_CATALOG.get(planId); // Map: __proto__ 等の想定外キーを引かない" },
        { type: "add", lineNoNew: 15, content: "  if (!plan) return NextResponse.json({ error: 'INVALID_PLAN' }, { status: 400 });" },
        { type: "add", lineNoNew: 16, content: "  const amount = plan.priceJpy * quantity; // 金額は常にサーバーで算出" },
        { type: "context", lineNoOld: 10, lineNoNew: 17, content: "  const charge = await billing.charge({ planId, amount });" },
        { type: "context", lineNoOld: 11, lineNoNew: 18, content: "  return NextResponse.json({ status: 'PAID', amount: charge.amount });" },
        { type: "context", lineNoOld: 12, lineNoNew: 19, content: "}" },
      ],
      reviewFeedback:
        "正解: クライアントが送る amount を受け取らず（スキーマ外のキーとして破棄）、サーバー側の料金表から「単価 × 数量」で金額を算出しています。planId は列挙型、quantity は上限付き整数で検証し、料金表は Map で引くため __proto__ のような想定外のキーでも既定オブジェクトを拾いません。通信途中で amount をどう書き換えても、請求額は常に正規価格になります。",
    },
    {
      id: "C",
      title: "サーバー側で amount を zod で検証し、0円以下や上限超えの不正な金額を拒否する",
      summary: "planId と amount をスキーマで検証し、1円〜上限額の範囲外や小数を 400 で弾いてから決済する",
      filePath: "src/app/api/checkout/route.ts",
      isCorrect: false,
      diffLines: [
        { type: "add", lineNoNew: 6, content: "const CheckoutSchema = z.object({" },
        { type: "add", lineNoNew: 7, content: "  planId: z.enum(['pro_monthly', 'team_monthly'])," },
        { type: "add", lineNoNew: 8, content: "  amount: z.number().int().min(1).max(1_000_000), // 0円・マイナス・巨額を拒否" },
        { type: "add", lineNoNew: 9, content: "}); // 定義外のキーは parse 時に取り除かれる" },
        { type: "context", lineNoOld: 8, lineNoNew: 10, content: "export async function POST(req: NextRequest) {" },
        { type: "remove", lineNoOld: 9, content: "  const { planId, amount } = await req.json();" },
        { type: "add", lineNoNew: 11, content: "  const parsed = CheckoutSchema.safeParse(await req.json());" },
        { type: "add", lineNoNew: 12, content: "  if (!parsed.success) return NextResponse.json({ error: 'INVALID_REQUEST' }, { status: 400 });" },
        { type: "add", lineNoNew: 13, content: "  const { planId, amount } = parsed.data;" },
        { type: "add", lineNoNew: 14, content: "  const plan = PLAN_CATALOG.get(planId); // Map: 想定外のキーを引かない" },
        { type: "add", lineNoNew: 15, content: "  if (!plan) return NextResponse.json({ error: 'INVALID_PLAN' }, { status: 400 });" },
        { type: "add", lineNoNew: 16, content: "  auditLog.info('checkout.validated', { planId, amount });" },
        { type: "context", lineNoOld: 10, lineNoNew: 17, content: "  const charge = await billing.charge({ planId, amount });" },
        { type: "context", lineNoOld: 11, lineNoNew: 18, content: "  return NextResponse.json({ status: 'PAID', amount: charge.amount });" },
        { type: "context", lineNoOld: 12, lineNoNew: 19, content: "}" },
      ],
      reviewFeedback:
        "不正解: スキーマ検証も範囲チェックも「値の形」を整えるだけです。amount: 100 は 1〜1,000,000 の範囲に収まる正しい整数なので、そのまま通って ¥100 で決済されます。料金表から plan を引いているのに、請求額にはクライアントの amount を使っている点が致命的です。金額は受け取らず、plan.priceJpy × quantity でサーバーが決める必要があります。",
    },
  ] as PatchOption[], ["C", "A", "B"]),
  digest: {
    stageId: "0-1",
    labId: "LAB-BAS-001",
    cweCode: "CWE-472",
    cweName: "External Control of Assumed-Immutable Web Parameter (価格改ざん)",
    owaspRef: "OWASP Top 10 A04:2021 — Insecure Design（金額をクライアントに決めさせる設計）",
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
- Validate request bodies with a schema (e.g., zod): enums for identifiers, bounded integers for \`quantity\`, and strip unknown keys such as \`amount\`.
- Look up catalog entries with \`Map\` or \`Object.hasOwn\`, never plain \`obj[userKey]\` (avoids \`__proto__\` / \`constructor\` lookups).
- Grant entitlements only after a server-verified payment webhook, re-checking amount and product on the server.`,
  } as StageDigestCarte,
};

// ============================================================
// STAGE 1-2: Exposed Secret Key in Client Bundle (CWE-798 / CWE-284)
// ============================================================
export const STAGE_12_DATA = {
  leakedApiKey: "sk_live_acme_9941_exposed_key",
  clientBundleCode: `// _next/static/chunks/app/admin/dashboard-84f1c2.js（本番ビルドの公開JSを整形して表示）
// ブラウザがページ表示時に自動でダウンロードするファイル
"use strict";
const API_BASE = "https://admin.acmecorp-ai.internal";
// AIが生成したコードに NEXT_PUBLIC_ プレフィックスを付けたためビルド時に平文埋め込みされた
const ADMIN_API_KEY = "sk_live_acme_9941_exposed_key";

async function fetchAllUsers() {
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
  guide: {
    brief: [
      "社内管理画面のユーザー一覧APIは、ログインしていなくても「ある鍵」さえあれば呼び出せる作りになっています。",
      "ブラウザに配信される公開JavaScriptを調べ、その鍵で全ユーザー一覧を取得してください。",
    ],
    hints: [
      {
        label: "着眼点",
        body: "フロントエンドのコードは、サイトを開いた全員のブラウザにダウンロードされます。管理APIを呼ぶコードが、必要な情報ごとそのまま入っていないか確認しましょう。",
      },
      {
        label: "調査手順",
        body: "「公開JS」タブのコードを読み、API を呼ぶときに付けているヘッダ名とその値を探します。見つけた値を x-admin-api-key 欄に貼り付けて「API実行」を押します。",
      },
      {
        label: "入力例",
        body: "ADMIN_API_KEY に代入されている sk_live_ で始まる文字列が、ヘッダに載せている値です。",
      },
    ],
    successCriteria: "未ログインのままユーザー一覧（200 OK）が返れば再現成功です。",
    practiceSteps: [
      "【最優先】露出した鍵は、コードを直すより先に発行元で即時失効し、新しい鍵にローテーションする。修正版をデプロイしても、配布済みのJS・CDN・検索エンジンのキャッシュから古い鍵は漏れ続ける。",
      "失効までの期間のアクセスログを調べ、漏れた鍵が第三者に使われていないか確認する。使われていればインシデント対応に切り替える。",
      "秘密情報は NEXT_PUBLIC_ や VITE_ などクライアント公開用の接頭辞を付けない環境変数に置き、Route Handler・Server Action・Server Component の中だけで参照する。サーバー専用モジュールには import 'server-only' を付けて誤用をビルド時に止める。",
      "管理APIは静的な共有キーではなく、Auth.js（v5 の auth()）などで検証したセッションとロールで認可する。未ログインは 401、権限不足は 403。",
      "CI に gitleaks や GitHub Secret Scanning（push protection）を入れ、ソースだけでなくビルド成果物（.next/static）にも鍵が含まれていないか検査する。",
    ],
    ruleSlug: "cwe-798-no-client-secrets",
    ruleGlobs: "**/*.{ts,tsx,js,jsx}, .env*, next.config.*",
  } as StageLabGuide,
  beginnerGuide: {
    analogyTitle: "日常の例え: 「金庫の暗証番号」を玄関のチラシに印刷して配っている状態",
    analogyBody:
      "Next.js や Vite で作るWebアプリのフロントエンド（Reactの画面コード）は、サイトを開いた人のパソコンやスマホに丸ごとダウンロードされて動きます。そのため `.env` に書いた秘密鍵でも、`NEXT_PUBLIC_` を付けて画面側から参照すると、ビルド時にJavaScriptファイルの中へ平文で貼り付けられてしまいます。ログインしていない部外者でも、ブラウザの開発者ツールでJSファイルを開くだけで秘密鍵を数秒で拾い出せます。",
    aiPitfallNote:
      "Cursor や v0 などのAIツールに「管理画面からユーザー一覧APIを呼ぶコードを書いて」と頼むと、手軽さを優先して `NEXT_PUBLIC_ADMIN_API_KEY` を生成してしまうケースが非常に多く報告されています。",
    businessImpact:
      "露出した管理APIキーやサービスロールキー（例: Supabase service_role / Stripe Secret Key）を悪用されると、全顧客の個人情報抜き取りやDB破壊・不正課金が一瞬で発生します。",
  },
  patchOptions: arrangeOptions([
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
        "不正解: Base64 は暗号化ではなく単なる文字の変換です。1秒でデコードでき、そもそも開発者ツールのネットワークタブには送信したヘッダの値がそのまま表示されます。鍵がブラウザに届く限り、隠し方を工夫しても保護にはなりません。",
    },
    {
      id: "B",
      title: "Option B: 共有キー認証を廃止し、Auth.js のセッションと admin ロールで認可する",
      summary: "鍵をブラウザに渡す設計をやめ、サーバーで検証したログインセッションとロールで判定する",
      filePath: "src/app/api/admin/users/route.ts",
      isCorrect: true,
      diffLines: [
        { type: "add", lineNoNew: 1, content: "import { auth } from '@/auth'; // Auth.js v5" },
        { type: "context", lineNoOld: 1, lineNoNew: 2, content: "import { NextRequest, NextResponse } from 'next/server';" },
        { type: "context", lineNoOld: 2, lineNoNew: 3, content: "" },
        { type: "remove", lineNoOld: 3, content: "export async function GET(req: NextRequest) {" },
        { type: "remove", lineNoOld: 4, content: "  if (req.headers.get('x-admin-api-key') !== process.env.NEXT_PUBLIC_ADMIN_API_KEY) {" },
        { type: "remove", lineNoOld: 5, content: "    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });" },
        { type: "add", lineNoNew: 4, content: "export async function GET() {" },
        { type: "add", lineNoNew: 5, content: "  const session = await auth();" },
        { type: "add", lineNoNew: 6, content: "  if (!session?.user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });" },
        { type: "add", lineNoNew: 7, content: "  if (session.user.role !== 'admin') {" },
        { type: "add", lineNoNew: 8, content: "    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });" },
        { type: "context", lineNoOld: 6, lineNoNew: 9, content: "  }" },
        { type: "context", lineNoOld: 7, lineNoNew: 10, content: "  const users = await db.users.findMany({ select: { id: true, email: true, role: true } });" },
        { type: "context", lineNoOld: 8, lineNoNew: 11, content: "  return NextResponse.json({ users });" },
        { type: "context", lineNoOld: 9, lineNoNew: 12, content: "}" },
      ],
      reviewFeedback:
        "正解: ブラウザに鍵を渡す「共有キー認証」そのものをやめ、サーバーで検証したログインセッション（Auth.js v5 の auth()）と admin ロールで認可しています。クライアント側の fetchAllUsers からヘッダ送信を削除し、NEXT_PUBLIC_ADMIN_API_KEY も廃止します。ただしコード修正だけでは不十分で、すでに配布された鍵は発行元で即時に失効・ローテーションすることが最優先です。",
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
        "不正解: Referer ヘッダは curl -H 'Referer: https://admin.acmecorp-ai.internal' のように送信側が自由に設定できます。鍵は公開JSに残ったままなので、攻撃者は Referer を付けて呼ぶだけで突破できます。",
    },
  ] as PatchOption[], ["B", "C", "A"]),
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
- Protect every \`/api/admin/*\` endpoint with a server-verified session (Auth.js v5: \`const session = await auth()\`) and explicit role authorization (\`session.user.role === 'admin'\`), never a static shared key sent from the browser. Return 401 when unauthenticated and 403 when the role is insufficient.
- Mark server-only modules with \`import 'server-only'\`. If a secret was ever shipped to the client, treat it as compromised: revoke and rotate it before deploying the code fix.`,
  } as StageDigestCarte,
};

// ============================================================
// STAGE 2-1: IDOR (CWE-639) — Enriched with beginner analogy
// ============================================================
export const STAGE_21_DATA = {
  guide: {
    brief: [
      "あなたは株式会社アーククラウド開発（TEN-4402）の請求書閲覧担当としてログインしています。",
      "請求書APIを調べ、自社以外の会社の請求書が見えてしまうことを確認してください。",
    ],
    hints: [
      {
        label: "着眼点",
        body: "URL の末尾にある数字（請求書ID）に注目しましょう。サーバーは「その請求書があなたの会社のものか」を確認しているでしょうか？",
      },
      {
        label: "調査手順",
        body: "アドレス欄の /api/invoices/1042 の数字を前後の番号に変えて Send を押します。返ってきた請求書の請求先（テナントID）が自社の TEN-4402 と違うか確認しましょう。",
      },
      {
        label: "入力例",
        body: "/api/invoices/1041 を開くと、別の会社（TEN-1088）の請求書が返ってきます。",
      },
    ],
    successCriteria: "自社（TEN-4402）以外の請求書が 200 OK で表示されれば再現成功です。",
    practiceSteps: [
      "テナントやユーザーに属するデータは、検索条件に必ず所有者（検証済みのセッション／JWT から得た tenantId）を含める。ID だけで取得しない。",
      "権限がない場合も存在しない場合も、同じ 404 を返す。403 と 404 を出し分けると「その ID は存在する」ことが外から分かり、ID の列挙に使われる。",
      "テナントIDはヘッダやクエリなど利用者が送る値からは取らず、署名検証済みのトークンかサーバー側セッションからのみ取得する。",
      "可能なら DB 側でも行レベルセキュリティ（PostgreSQL の RLS など）でテナント境界を強制し、アプリ側の実装漏れに備える。",
      "連番ではなく推測しにくい ID（UUIDv7 など）を使うのは多層防御として有効だが、それだけでは対策にならない。拒否は監査ログに残し、短時間に大量の 404 を出すアクセスを検知する。",
    ],
    ruleSlug: "cwe-639-object-level-authorization",
    ruleGlobs: "**/api/**/*.{ts,js}, **/routes/**/*.{ts,js}, **/*.repository.ts",
  } as StageLabGuide,
  beginnerGuide: {
    analogyTitle: "日常の例え: 「本人確認（認証）」だけで「どの部屋の鍵か（認可）」を確認しないホテル",
    analogyBody:
      "ホテルのフロントで『宿泊者リストに名前があるか確認する』のが【認証（ログイン）】です。一方、『そのお客さんが本当に1041号室の契約者か確認してから鍵を渡す』のが【認可（アクセス制御）】です。今回の請求書APIはログイン済みか（認証）だけを見て、URLの番号を 1042 から 1041 に変えただけで他社の請求書（他人の部屋の鍵）を渡してしまっています。",
    businessImpact:
      "顧客の請求明細・法人番号・銀行口座情報・NDA割引条件が連番で全件抜き取られ、個人情報保護法に基づく漏洩報告義務・損害賠償・大口顧客の解約につながります。",
  },
  patchOptions: arrangeOptions(IDOR_PATCH_OPTIONS, ["C", "B", "A"]),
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
  guide: {
    brief: [
      "社内管理ポータルのログイン処理に SQL インジェクションの脆弱性があります。",
      "パスワードを知らないまま、管理者としてログインを突破してください。入力のたびに、サーバーが組み立てる SQL が下に表示されます。",
    ],
    hints: [
      {
        label: "着眼点",
        body: "入力したメールアドレスは、SQL の中で '（シングルクォート）に囲まれた「文字データ」として埋め込まれます。入力に ' を含めるとどうなるか、SQL の表示を見ながら試してみましょう。",
      },
      {
        label: "調査手順",
        body: "' で文字データを終わらせたあと、① 常に真になる条件（OR …）を足すか、② 後ろのパスワード照合を SQL のコメント（--）で無効化すると、WHERE 条件の意味が変わります。色分けで「命令として実行される部分」を確認しながら組み立てましょう。",
      },
      {
        label: "入力例",
        body: "メールアドレス欄に ' OR 1=1 -- と入力して送信します（admin@acmecorp.jp'-- でも突破できます）。",
      },
    ],
    successCriteria: "パスワードを知らないままログイン（200 OK）できれば再現成功です。",
    practiceSteps: [
      "SQL は必ずプレースホルダ（プリペアドステートメント）で実行する。Prisma ならクエリAPI（findUnique など）を使い、生SQLが必要な場合もタグ付きテンプレートの $queryRaw を使う。$queryRawUnsafe や文字列連結は使わない。",
      "パスワードは SQL で照合せず、ユーザーを取得してからアプリ側で bcrypt や argon2id で検証する。",
      "DB のエラーメッセージを利用者にそのまま返さない。構文エラーの文面は攻撃者にとってのヒントになる。",
      "アプリ用 DB ユーザーの権限を必要最小限にし（DDL 不可・必要なテーブルのみ）、ログインにはレート制限と多要素認証を組み合わせる。",
      "CI で Semgrep や CodeQL などの静的解析を動かし、文字列連結によるクエリ組み立てを検出する。",
    ],
    ruleSlug: "cwe-89-parameterized-queries",
    ruleGlobs: "**/*.{ts,js}, **/*.sql, prisma/**",
  } as StageLabGuide,
  beginnerGuide: {
    analogyTitle: "日常の例え: 「検索メモ」の途中に『または全部出して』と命令を紛れ込ませる",
    analogyBody:
      "Webアプリはログイン時、データベースに向かって『メールアドレスが 〇〇 で、パスワードが △△ のユーザーを探して』という命令文（SQL）を組み立てて送ります。もし入力された文字をそのまま文章につなぎ合わせると、攻撃者が入力した `' OR 1=1 --` の先頭の `'` が「メールアドレスの文字データはここで終わり」という閉じカッコの役割を果たし、続く `OR 1=1`（常に真になる条件）と `--`（それ以降のパスワード照合をコメントとして無効化）が「命令の一部」として解釈され、パスワードなしで管理者ログインを突破されてしまいます。",
    businessImpact:
      "認証バイパスによる管理者アカウント乗っ取りにとどまらず、全顧客テーブルの抜き取り、データ改ざん・削除、さらにはOSコマンド実行まで発展しうる最も危険度の高い脆弱性の一つです。",
  },
  patchOptions: arrangeOptions([
    {
      id: "A",
      title: "入力から危険な記号やキーワードを除去してから、これまでどおり SQL 文を組み立てる",
      summary: "コメント記号・セミコロン・OR / UNION などをブロックリストで取り除き、長さも制限してからクエリを実行する",
      filePath: "src/app/api/auth/login/route.ts",
      isCorrect: false,
      diffLines: [
        { type: "context", lineNoOld: 6, lineNoNew: 6, content: "export async function POST(req: NextRequest) {" },
        { type: "context", lineNoOld: 7, lineNoNew: 7, content: "  const { email, password } = await req.json();" },
        { type: "add", lineNoNew: 8, content: "  // SQLインジェクションでよく使われる記号やキーワードを入力から取り除く" },
        { type: "add", lineNoNew: 9, content: "  const BLOCKLIST = ['--', ';', '/*', '*/', ' OR ', ' UNION '];" },
        { type: "add", lineNoNew: 10, content: "  let safeEmail = String(email).trim();" },
        { type: "add", lineNoNew: 11, content: "  for (const token of BLOCKLIST) safeEmail = safeEmail.replaceAll(token, '');" },
        { type: "add", lineNoNew: 12, content: "  if (safeEmail.length > 254) {" },
        { type: "add", lineNoNew: 13, content: "    return NextResponse.json({ error: 'INVALID_EMAIL' }, { status: 400 }); // RFC 上限" },
        { type: "add", lineNoNew: 14, content: "  }" },
        { type: "remove", lineNoOld: 8, content: "  const sql = `SELECT * FROM users WHERE email = '${email}' AND password_hash = '${hash(password)}'`;" },
        { type: "add", lineNoNew: 15, content: "  const sql = `SELECT * FROM users WHERE email = '${safeEmail}' AND password_hash = '${hash(password)}'`;" },
        { type: "context", lineNoOld: 9, lineNoNew: 16, content: "  const rows = await db.rawQuery(sql);" },
        { type: "context", lineNoOld: 10, lineNoNew: 17, content: "  if (rows.length === 0) return NextResponse.json({ error: 'INVALID_CREDENTIALS' }, { status: 401 });" },
      ],
      reviewFeedback:
        "不正解: ブロックリストは書き方を変えるだけで回避されます。たとえば小文字の ' or 1=1 or 'a'='a は -- も大文字の \" OR \" も含まず、末尾のクォートが元の SQL の閉じクォートと噛み合って WHERE 条件全体が真になります（AND は OR より先に評価されるため、パスワード条件も無意味になります）。記号を消すのではなく、プレースホルダで命令とデータを構造的に分離する必要があります。",
    },
    {
      id: "B",
      title: "プレースホルダでユーザーを検索し、パスワードは取得後に bcrypt で照合する",
      summary: "SQL 文に入力値を埋め込まず $1 にバインドしてユーザーを取得し、パスワードハッシュはアプリ側で比較する",
      filePath: "src/app/api/auth/login/route.ts",
      isCorrect: true,
      diffLines: [
        { type: "context", lineNoOld: 6, lineNoNew: 6, content: "export async function POST(req: NextRequest) {" },
        { type: "context", lineNoOld: 7, lineNoNew: 7, content: "  const { email, password } = await req.json();" },
        { type: "remove", lineNoOld: 8, content: "  const sql = `SELECT * FROM users WHERE email = '${email}' AND password_hash = '${hash(password)}'`;" },
        { type: "remove", lineNoOld: 9, content: "  const rows = await db.rawQuery(sql);" },
        { type: "add", lineNoNew: 8, content: "  const rows = await db.query(" },
        { type: "add", lineNoNew: 9, content: "    'SELECT id, email, role, password_hash FROM users WHERE email = $1 LIMIT 1'," },
        { type: "add", lineNoNew: 10, content: "    [email] // $1 にバインドされた値は SQL の構文として解釈されない" },
        { type: "add", lineNoNew: 11, content: "  );" },
        { type: "add", lineNoNew: 12, content: "  const user = rows[0];" },
        { type: "add", lineNoNew: 13, content: "  // パスワードは SQL で比較せず、取得後に bcrypt で照合する" },
        { type: "add", lineNoNew: 14, content: "  if (!user || !(await bcrypt.compare(password, user.password_hash))) {" },
        { type: "add", lineNoNew: 15, content: "    return NextResponse.json({ error: 'INVALID_CREDENTIALS' }, { status: 401 });" },
        { type: "add", lineNoNew: 16, content: "  }" },
      ],
      reviewFeedback:
        "正解: プレースホルダ（$1）を使うことで、入力値 `' OR 1=1 --` は SQL の構文ではなく「ただの文字列値」として扱われます。さらにパスワード照合を SQL ではなく bcrypt.compare で行うことで、認証の設計としても実務の基準を満たします。",
    },
    {
      id: "C",
      title: "ログインフォームでメールアドレス形式を厳密に検証し、記号を含む入力を送信させない",
      summary: "input の type と送信前の正規表現チェックで、クォートや空白を含むメールアドレスをサーバーへ送らない",
      filePath: "src/components/AdminLoginForm.tsx",
      isCorrect: false,
      diffLines: [
        { type: "add", lineNoNew: 10, content: "// RFC 5322 の簡易版。クォート・空白・コメント記号を含む入力は通さない" },
        { type: "add", lineNoNew: 11, content: "const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$/;" },
        { type: "context", lineNoOld: 10, lineNoNew: 12, content: "export function AdminLoginForm({ onLogin }: Props) {" },
        { type: "add", lineNoNew: 13, content: "  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {" },
        { type: "add", lineNoNew: 14, content: "    const email = String(new FormData(e.currentTarget).get('email'));" },
        { type: "add", lineNoNew: 15, content: "    if (!EMAIL_RE.test(email)) {" },
        { type: "add", lineNoNew: 16, content: "      e.preventDefault(); // 形式外の入力はサーバーへ送らない" },
        { type: "add", lineNoNew: 17, content: "      return setError('メールアドレスの形式が正しくありません');" },
        { type: "add", lineNoNew: 18, content: "    }" },
        { type: "add", lineNoNew: 19, content: "    onLogin(e);" },
        { type: "add", lineNoNew: 20, content: "  };" },
        { type: "remove", lineNoOld: 11, content: "  return <form onSubmit={onLogin}>{children}</form>;" },
        { type: "add", lineNoNew: 21, content: "  return <form onSubmit={handleSubmit}>{children}</form>;" },
      ],
      reviewFeedback:
        "不正解: 正規表現のチェックもフォームの制約も、利用者のブラウザの中で動く処理です。攻撃者はこのフォームを使わず、API へ直接 POST するだけで素通りできます。SQL インジェクション対策は、必ずサーバー側のクエリ実行層（プレースホルダ）で行います。",
    },
  ] as PatchOption[], ["A", "C", "B"]),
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
      "パスワードなしでの管理者ログイン突破、データベース内の全機密テーブル抽出・改ざん・削除（CVSS v3.1: 9.8 Critical / AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H）。",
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

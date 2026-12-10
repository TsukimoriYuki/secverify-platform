import type { ScaffoldingPilot } from "@/data/scaffoldingPilotData";

/**
 * 足場 UI の横展開 第 3 弾（2/2）：演習ステージ 0-1（価格改ざん）と 1-2（秘密鍵の露出）。
 * すべて擬似デモで、実際の通信・決済は一切行わない。値はダミー。
 */
export const EXT_PILOTS_6: Record<string, ScaffoldingPilot> = {
  /* ============================== ステージ 0-1：価格改ざん ============================== */
  "stage-0-1": {
    id: "stage-0-1",
    hook: {
      id: "s01-hook",
      title: "開発者ツールで金額を 1 円に書き換えたら、9,800 円のコースが買えた",
      intro:
        "購入ボタンは、画面の金額（9,800 円）を、そのままサーバーへ送ります。送る直前に、この金額を書き換えると、どうなるでしょうか？ 擬似デモで確かめます（実際の決済はしません）。",
      inputLabel: "送信する amount（円・編集できます）",
      initial: "9800",
      chips: [
        { label: "正規：画面のまま（9800）", value: "9800" },
        { label: "攻撃：1 円に書き換え", value: "1" },
        { label: "攻撃：マイナスにして返金を狙う", value: "-9800" },
      ],
      request: (v) => `POST /api/checkout HTTP/1.1\nContent-Type: application/json\n\n{ "courseId": "web-sec-101", "amount": ${v} }`,
      simulate: (v) => {
        const n = Number(v);
        if (Number.isFinite(n) && n !== 9800) {
          return {
            breached: true,
            log: [
              "HTTP/1.1 200 OK",
              `{ "status": "paid", "charged": ${n}, "course": "web-sec-101" }`,
              `⚠ 本来 9,800 円のコースに、${n} 円の請求が成立しました。サーバーが、クライアントの金額をそのまま信じています。`,
            ],
          };
        }
        return { breached: false, log: ["HTTP/1.1 200 OK", '{ "status": "paid", "charged": 9800, "course": "web-sec-101" }', "（正しい金額で、決済されました）"] };
      },
      think: {
        question: "1 円で買えてしまった、直接の原因は？",
        options: [
          "金額を、クライアントから受け取り、サーバー側で再計算しなかった",
          "決済会社の API が遅かった",
          "コースの名前が長かった",
        ],
        answer: 0,
        explain: "ブラウザの値は、利用者が自由に書き換えられます。金額は、サーバーの商品マスタから、毎回、計算します（CWE-472）。",
      },
      essence: [
        "画面の入力欄の検証（JavaScript）は、親切のための補助です。守りは、サーバー側で行います。",
        "クライアントから受け取るのは、「何を（商品 ID）」と「いくつ（数量）」だけです。金額・割引・送料は、サーバーが、マスタから計算します。",
        "決済では、サーバーが作った金額で、決済のセッションを作り、決済会社からの通知（Webhook）で、確定します。",
      ],
      fix: {
        beforeLabel: "Before（クライアントの金額を信じる）",
        before: "const { courseId, amount } = req.body;\nawait charge(userId, amount);",
        afterLabel: "After（サーバーのマスタで計算）",
        after: "const { courseId, quantity } = req.body;\nconst course = await db.course.findUnique({ where: { id: courseId } });\nconst amount = course.price * clampQuantity(quantity);\nawait charge(userId, amount);",
        note: "amount を 1 や -9800 に書き換えて送っても、請求額が 9,800 円のままであることを確かめます。",
      },
    },
    lens: {
      title: "クライアント値の限界を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：お客さんが、レジに出す前の値札を、自分で書き換えるようなものです。レジ（サーバー）が、値札を見ず、棚の正しい価格で計算すれば、防げます。",
          "1 行で：お金に関わる値は、お店（サーバー）が決める。",
        ],
      },
      tech: {
        paragraphs: [
          "フォームの hidden・readonly・JavaScript の検証は、攻撃者に、無関係です。curl やプロキシで、直接、リクエストを組み立てられるからです。",
          "サーバーは、(1) 商品 ID から価格を引き、(2) 数量の範囲を検証し（0 以下・極端な値を拒否）、(3) 合計を、サーバーで計算します。通貨・端数処理も、サーバーに揃えます。",
        ],
      },
      ops: {
        paragraphs: [
          "レビューでは、「price・amount・total」という名前が、リクエストの body から来ていないかを、探します。AI が生成した決済コードで、よく見つかります。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- 金額・割引・送料は、サーバーの商品マスタから計算する。リクエストの amount を使わない。\n- 数量は整数・1 以上・上限ありで検証する（負数・小数・極端な値を拒否）。\n- 決済の確定は、決済会社の Webhook（署名検証つき）で行う。",
        },
      },
    },
    stickies: {
      filename: "app/api/checkout/route.ts",
      code: `export async function POST(req: Request) {
  const { courseId, amount } = await req.json();

  // 画面で計算した金額を、そのまま請求する
  const charge = await stripe.paymentIntents.create({
    amount,
    currency: "jpy",
    metadata: { courseId },
  });

  return Response.json({ clientSecret: charge.client_secret });
}`,
      stickies: [
        { line: 1, color: "blue", title: "このファイルの役割", body: "購入の入口になる API です。ここで決めた金額が、実際の請求額になります。" },
        { line: 2, color: "yellow", title: "amount を body から受け取る", body: "利用者が、自由に書き換えられる値です。1 円や、マイナスの金額が、そのまま通ります。" },
        { line: 6, color: "yellow", title: "検証なしで請求", body: "金額の範囲も、商品の価格との一致も、確認していません。サーバーで、価格を引き直します。" },
        { line: 4, color: "green", title: "実務メモ：コメントが危険信号", body: "「画面で計算した金額を」というコメントは、設計の誤りの印です。レビューでは、必ず指摘します。" },
      ],
    },
    bridge: {
      title: "「金額を信じる」バグを、コードレビューで見抜こう",
      note: "決済や、カートの PR は、金額と数量の出どころを、最初に確認します。",
      actions: [
        { label: "🔍 PR コード監査 #102（Stripe Checkout の作成）に挑戦", action: { kind: "audit", id: "102" } },
        { label: "🔍 PR コード監査 #086（複数コースのカート）に挑戦", action: { kind: "audit", id: "086" } },
        { label: "⚔️ Mini Burp：注文シナリオで、値を書き換える", action: { kind: "lab", tab: "burp", index: 3 } },
      ],
    },
  },

  /* ============================== ステージ 1-2：秘密鍵の露出 ============================== */
  "stage-1-2": {
    id: "stage-1-2",
    hook: {
      id: "s12k-hook",
      title: "ブラウザの「ソースを表示」だけで、決済サービスの秘密鍵が見つかった",
      intro:
        "あるアプリは、決済サービスの秘密鍵を、環境変数に入れていました。その環境変数の「名前」が、NEXT_PUBLIC_ で始まるかどうかで、結果はどう変わるでしょうか？ 擬似デモで確かめます（ダミーの鍵です）。",
      inputLabel: "環境変数の名前（編集できます）",
      initial: "STRIPE_SECRET_KEY",
      chips: [
        { label: "正規：サーバー専用（STRIPE_SECRET_KEY）", value: "STRIPE_SECRET_KEY" },
        { label: "攻撃：NEXT_PUBLIC_ を付けた名前", value: "NEXT_PUBLIC_STRIPE_SECRET_KEY" },
      ],
      request: (v) => `# .env.production\n${v}=sk_live_EXAMPLE_NOT_REAL_0000\n\n# 公開されたサイトで、誰かが実行\n$ curl -s https://shop.acme.example/_next/static/chunks/main.js | grep -o "sk_live_[A-Za-z0-9_]*"`,
      simulate: (v) => {
        if (/^\s*(NEXT_PUBLIC_|VITE_|REACT_APP_|PUBLIC_)/.test(v)) {
          return {
            breached: true,
            log: [
              "sk_live_EXAMPLE_NOT_REAL_0000",
              "⚠ NEXT_PUBLIC_ で始まる変数は、ビルド時に、ブラウザ向けの JavaScript へ埋め込まれます。公開 URL から、誰でも、秘密鍵を取り出せます。",
            ],
          };
        }
        return { breached: false, log: ["（何も見つかりません）", "サーバー専用の変数は、ブラウザ向けの JavaScript に、含まれません。"] };
      },
      think: {
        question: "秘密鍵が、公開された直接の原因は？",
        options: [
          "秘密の値を、ブラウザ向けに公開される変数名（NEXT_PUBLIC_）で扱ったから",
          "鍵の文字数が、多すぎたから",
          "サーバーの OS が古かったから",
        ],
        answer: 0,
        explain: "ブラウザに届くコードは、すべて、利用者に見えます。秘密の値は、サーバー側にだけ置き、ブラウザには、公開してよい値（公開鍵）だけを渡します（CWE-540 / CWE-798）。",
      },
      essence: [
        "「公開してよい値（公開鍵・サイト ID）」と「秘密の値（秘密鍵・パスワード・API キー）」を、はっきり分けます。",
        "ブラウザ向けの変数名（NEXT_PUBLIC_・VITE_ など）は、「公開する」という宣言です。秘密の値には、付けません。",
        "すでに公開してしまった鍵は、削除するだけでは足りません。必ず「失効して、新しい鍵に替える」ことと、Git の履歴の確認が必要です。",
      ],
      fix: {
        beforeLabel: "Before（ブラウザ向けの変数名）",
        before: "NEXT_PUBLIC_STRIPE_SECRET_KEY=sk_live_...\n// ブラウザのコードから呼び出す",
        afterLabel: "After（サーバー専用＋API 経由）",
        after: "STRIPE_SECRET_KEY=sk_live_...        # サーバー専用\n// ブラウザは /api/checkout を呼び、秘密鍵は、サーバーだけが使う",
        note: "ビルド後の JavaScript を grep して、秘密鍵が含まれていないこと、公開してしまった旧い鍵が失効していることを確かめます。",
      },
    },
    lens: {
      title: "秘密の値の扱いを、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：金庫の暗証番号を、店の入口に貼り紙で書いてしまうようなものです。書いた人に悪気がなくても、通りかかった誰でも、見られます。",
          "1 行で：ブラウザに渡したものは、全部、世界に公開したのと同じ。",
        ],
      },
      tech: {
        paragraphs: [
          "ブラウザ向けのバンドルには、画面のコードと、公開用の環境変数が含まれます。ソースマップ・API の応答・HTML のコメントも、同じく、見えます。",
          "秘密鍵は、サーバー側（API ルート・Server Action）でだけ使い、ブラウザは、サーバーの API を呼びます。誤ってコミットした鍵は、履歴に残るので、失効が最優先です。",
        ],
      },
      ops: {
        paragraphs: [
          "CI に、シークレットのスキャン（gitleaks・GitHub の Secret scanning）を入れ、push の時点で検知します。鍵は、シークレット管理から、実行時に渡します。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- 秘密鍵・API キー・パスワードを、コード・.env のコミット・NEXT_PUBLIC_ 変数に入れない。\n- 秘密の値を使う処理は、サーバー側（API ルート・Server Action）に置く。\n- 鍵を誤って公開したら、削除ではなく失効 → 再発行 → 履歴の確認を行う。",
        },
      },
    },
    stickies: {
      filename: "lib/payments.ts",
      code: `import Stripe from "stripe";

// 画面のコンポーネントからも呼べるように、公開用の変数にした
const stripe = new Stripe(process.env.NEXT_PUBLIC_STRIPE_SECRET_KEY!);

export async function createCharge(amount: number) {
  return stripe.paymentIntents.create({
    amount,
    currency: "jpy",
  });
}

// 管理用の API キー（念のため、直接書いておく）
export const ADMIN_API_KEY = "ak_live_EXAMPLE_NOT_REAL_1234";`,
      stickies: [
        { line: 1, color: "blue", title: "このファイルの役割", body: "決済サービスを呼ぶ共通の関数です。ここを import した画面のコードは、ブラウザ向けのバンドルに入ります。" },
        { line: 4, color: "yellow", title: "NEXT_PUBLIC_ の秘密鍵", body: "ブラウザ向けの JavaScript に埋め込まれ、誰でも読めます。STRIPE_SECRET_KEY にして、サーバー側だけで使います。" },
        { line: 14, color: "yellow", title: "コードに直書きの API キー", body: "コードは、リポジトリにも、ビルドにも残ります。シークレット管理から、実行時に渡します。" },
        { line: 3, color: "green", title: "実務メモ：「便利」が漏えいの入口", body: "「画面からも呼べるように」は、設計の合図です。サーバーの API を作って、ブラウザは、それを呼びます。" },
      ],
    },
    bridge: {
      title: "秘密の置き場所の間違いを、コードレビューで見抜こう",
      note: "「便利のため」の設定が、鍵の公開につながります。",
      actions: [
        { label: "🔍 PR コード監査 #103（管理画面の秘密情報）に挑戦", action: { kind: "audit", id: "103" } },
        { label: "🔍 PR コード監査 #057（クライアント側の AI キー）に挑戦", action: { kind: "audit", id: "057" } },
        { label: "🔍 PR コード監査 #040（Stripe クライアントの初期化）に挑戦", action: { kind: "audit", id: "040" } },
      ],
    },
  },
  /* ============================== 実務コードレビュー（PR 監査）技法 ============================== */
  "pr-audit": {
    id: "pr-audit",
    hook: {
      id: "pra-hook",
      title: "「動くから LGTM」で通した検索 API から、全チケットが抜かれた",
      intro:
        "AI が書いた PR は、検索キーワードを SQL 文字列に直接つなげていました。テストは、通常のキーワードでしか動かしておらず、LGTM（問題なし）で、マージされました。検索ボックスに、細工した入力をすると、何が起きるでしょうか？ 擬似デモで確かめます。",
      inputLabel: "検索キーワード（編集できます）",
      initial: "invoice",
      chips: [
        { label: "正規：普通のキーワード", value: "invoice" },
        { label: "攻撃：条件を常に真にする入力", value: "x' OR '1'='1" },
      ],
      request: (v) => `GET /api/tickets/search?q=${v}\n\n// サーバー側の組み立て（PR の追加行）\nconst sql = "SELECT * FROM tickets WHERE title LIKE '%" + q + "%'";`,
      simulate: (v) => {
        if (/'/.test(v)) {
          return {
            breached: true,
            log: [
              "SELECT * FROM tickets WHERE title LIKE '%x' OR '1'='1%'",
              "200 OK  rows: 18,402（全顧客のチケット）",
              "⚠ テストは、通常のキーワードでしか動かしていないので、見逃されました。コードレビューが、最後の関門です。",
            ],
          };
        }
        return { breached: false, log: ["SELECT * FROM tickets WHERE title LIKE '%invoice%'", "200 OK  rows: 3", "（通常の入力では、問題なく動きます。だから、テストは、通ってしまいます）"] };
      },
      think: {
        question: "このバグを、レビューで見抜くための、最初の問いは？",
        options: [
          "外から来た値（q）が、そのまま、SQL という「命令」の文字列に入っていないか",
          "変数名が、分かりやすいか",
          "インデントが、揃っているか",
        ],
        answer: 0,
        explain: "レビューは、「入力 → 処理 → 出力」の流れを追います。外から来た値が、命令（SQL・シェル・HTML）に混ざる場所が、最も危険です（CWE-89）。",
      },
      essence: [
        "動くことと、安全なことは、別です。テストは、「正しい入力」で書かれがちで、悪意ある入力を、試しません。",
        "追加行（+）から、「誰の入力か（信用できるか）」「どこへ使うか」「確認は、どこにあるか」の 3 つを、1 行ずつ、書き出します。",
        "LGTM は、「危険な箇所が見当たらず、必要な対策も入っている」と確認できたときに、出します。確信がなければ、質問します。",
      ],
      fix: {
        beforeLabel: "Before（文字列連結）",
        before: "const sql = \"SELECT * FROM tickets WHERE title LIKE '%\" + q + \"%'\";",
        afterLabel: "After（パラメータ化）",
        after: "const rows = await db.query(\n  \"SELECT * FROM tickets WHERE title LIKE $1\",\n  [`%${q}%`]\n);",
        note: "細工した入力でも、全件が返らず、文字として検索されることを確かめます。",
      },
    },
    lens: {
      title: "コードレビューの見方を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：レビューは、建物の検査です。見た目がきれいでも、非常口の鍵が壊れていないかを、図面と現場で確かめます。",
          "1 行で：入力が、命令に混ざる場所と、確認の抜けを探す。",
        ],
      },
      tech: {
        paragraphs: [
          "追加行について、(1) 入力の出どころ、(2) 使われる先（SQL・シェル・HTML・URL・ファイルパス）、(3) 途中の検証・エスケープ・認可、の順に確認します。",
          "認可の確認（誰のデータか）と、出力の安全化（エスケープ）も、同時に見ます。LGTM の PR でも、対策が入っているかを、積極的に確認します。",
        ],
      },
      ops: {
        paragraphs: [
          "レビューのチェックリストと、自動検査（SAST・依存関係スキャン）を併用します。AI が生成した PR は、見た目が整っているぶん、見落としやすいので、とくに注意します。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- 外部入力を SQL・シェル・HTML・パスに連結しない（パラメータ化・許可リスト・エスケープ）。\n- データを返す API は、必ず、リソースの持ち主を確認する。\n- 変更には、悪意ある入力のテスト（異常系）を 1 件以上入れる。",
        },
      },
    },
    stickies: {
      filename: "app/api/tickets/search/route.ts",
      code: `export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";

  // AI が生成：動作確認済み
  const sql = "SELECT * FROM tickets WHERE title LIKE '%" + q + "%'";
  const rows = await db.unsafeQuery(sql);

  return Response.json(rows);
}`,
      stickies: [
        { line: 1, color: "blue", title: "このファイルの役割", body: "チケットを検索する API です。誰でも、検索ボックスから、このコードを動かせます。" },
        { line: 2, color: "yellow", title: "q は外から来た値", body: "利用者が、自由に決められる文字列です。ここから先は、すべて「信用できない値」として扱います。" },
        { line: 5, color: "yellow", title: "文字列で SQL を組み立て", body: "q が、命令の一部になります。パラメータ化（プレースホルダー）に替えます。" },
        { line: 8, color: "green", title: "実務メモ：認可も確認", body: "検索結果が、ログインしているユーザーの範囲に、絞られているかも、確認します。" },
      ],
    },
    bridge: {
      title: "実際の PR を読んで、見抜く練習をしよう",
      note: "PR コード監査（80 問）は、AI が書いた PR を読んで、危険な行を見つける演習です。ヒントは、3 段階で開けます。",
      actions: [
        { label: "🔍 PR コード監査 #108（チケット検索）に挑戦", action: { kind: "audit", id: "108" } },
        { label: "🔍 PR コード監査 #055（監査ログ検索）に挑戦", action: { kind: "audit", id: "055" } },
        { label: "🔍 PR コード監査 #117（トークン検証）に挑戦", action: { kind: "audit", id: "117" } },
      ],
    },
  },

  /* ============================== アクセスログ調査と攻撃チェーン追跡 ============================== */
  incident: {
    id: "incident",
    hook: {
      id: "inc-hook",
      title: "失敗が多い IP を遮断して安心したら、本当の侵入元は別だった",
      intro:
        "アクセスログには、198.51.100.20 から、ログイン失敗が大量に並んでいます。担当者は、この IP を遮断して「対応完了」としました。ところが、被害は止まりませんでした。遮断する IP を選んで、確かめます（ダミーのログです）。",
      inputLabel: "遮断する IP（編集できます）",
      initial: "198.51.100.20",
      chips: [
        { label: "失敗が多い IP を遮断", value: "198.51.100.20" },
        { label: "成功ログイン元の IP を遮断", value: "192.0.2.77" },
      ],
      request: (v) => `# access.log（抜粋・ダミー）\n02:10:11 198.51.100.20  POST /login 401 ×11（総当たり）\n02:13:58 192.0.2.77     POST /login 200（tanaka・成功）\n02:14:02 192.0.2.77     POST /settings/forward 200（転送ルール作成）\n\n$ iptables -A INPUT -s ${v} -j DROP`,
      simulate: (v) => {
        if (v.trim() === "192.0.2.77") {
          return { breached: false, log: ["192.0.2.77 からのアクセスを遮断しました。", "転送ルールの削除とセッション失効も、あわせて実施", "（攻撃チェーンの「成功した」ところを、止められました）"] };
        }
        return {
          breached: true,
          log: [
            "$ iptables -A INPUT -s " + v.trim() + " -j DROP    # 失敗しただけの IP",
            "02:31:40 192.0.2.77  GET /export/customers.csv 200  ← 被害は、続いている",
            "⚠ 失敗の数ではなく、「成功のあとに何が起きたか」を追う必要があります。",
          ],
        };
      },
      think: {
        question: "ログ調査で、本当に追うべきものは？",
        options: [
          "失敗の多さではなく、「成功」したアクセスと、そのあとの行動の連なり（攻撃チェーン）",
          "いちばんアクセス数が多い IP",
          "いちばん古いログの行",
        ],
        answer: 0,
        explain: "攻撃は、「偵察 → 侵入 → 権限の拡大 → 持ち出し」の連なりです。成功した時刻から、前後を時系列で追って、被害の範囲を確定します。",
      },
      essence: [
        "ログは、時刻・送信元・メソッド・パス・ステータスで読みます。401 の連続のあとの 200 は、侵入の合図です。",
        "成功したアカウントと IP を特定したら、そのセッションの、その後の操作（設定変更・ダウンロード）を、すべて追います。",
        "封じ込めは、遮断・セッション失効・パスワードの強制リセット・転送ルールの解除を、セットで行います。",
      ],
      fix: {
        beforeLabel: "Before（失敗の多い IP だけ遮断）",
        before: "iptables -A INPUT -s 198.51.100.20 -j DROP",
        afterLabel: "After（成功の経路を特定し、まとめて封じ込め）",
        after: "grep \" 200 \" access.log | grep 192.0.2.77   # 成功後の行動を追う\n# 失効：セッション・パスワード・転送ルール、遮断：192.0.2.77",
        note: "遮断後に、同じアカウントの操作が止まっていること、転送ルールが消えていることを確かめます。",
      },
    },
    lens: {
      title: "ログ調査と攻撃チェーンを、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：防犯カメラの映像で、「ドアをガチャガチャした人」より、「鍵を開けて入った人」を追うようなものです。",
          "1 行で：成功した経路と、そのあとの行動を、時系列でつなぐ。",
        ],
      },
      tech: {
        paragraphs: [
          "アクセスログ・認証ログ・アプリのログを、同じタイムゾーンで並べ、IP・アカウント・セッション ID をキーに、横断します。IoC（IP・ハッシュ・アカウント）を抽出し、横展開（他アカウントへの広がり）も確認します。",
          "MITRE ATT&CK の戦術（初期アクセス・永続化・持ち出し）に当てはめると、抜けを減らせます。",
        ],
      },
      ops: {
        paragraphs: [
          "調査は、コピーしたログに対して行い、結論には、根拠のログ行を添えます。ログの保管期間と、時刻同期（NTP）を、平時に整えておきます。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- ログの結論には、根拠の行（時刻・IP・パス・ステータス）を必ず添える。\n- 失敗の件数だけで判断せず、成功したアクセスと、その後の操作を追う。\n- 封じ込めは、遮断・セッション失効・資格情報の再発行・設定の巻き戻しを、セットで行う。\n- 調査は、コピーしたログで行い、元のログを変更しない。",
        },
      },
    },
    stickies: {
      filename: "runbooks/triage-access-log.sh",
      code: `#!/bin/bash
LOG=/evidence/access.log

# 失敗が多い IP を探す
grep " 401 " "$LOG" | awk '{print $2}' | sort | uniq -c | sort -rn | head

# 成功したログインを探す
grep "POST /login" "$LOG" | grep " 200 "

# 成功した IP の、その後の行動を追う
grep "192.0.2.77" "$LOG" | sort`,
      stickies: [
        { line: 1, color: "blue", title: "このファイルの役割", body: "初動で、アクセスログから、侵入の手がかりを探す手順書です。コピーした証拠に対して実行します。" },
        { line: 4, color: "yellow", title: "失敗の多い IP", body: "総当たりの「試行元」が分かります。ただし、成功した IP とは、限りません。" },
        { line: 7, color: "yellow", title: "成功したログイン", body: "ここが、侵入の瞬間です。時刻とアカウントを、必ず記録します。" },
        { line: 10, color: "green", title: "実務メモ：成功のあとを追う", body: "転送ルールの作成・データのダウンロードなど、侵入後の行動を、時系列で並べて報告します。" },
      ],
    },
    bridge: {
      title: "実際のログで、攻撃チェーンを追ってみよう",
      note: "インシデント調査は、本物そっくりのログから、時刻・IP・被害範囲を読み解く演習です。",
      actions: [
        { label: "🚨 インシデント調査（Case 01：不正ログイン）に挑戦", action: { kind: "incident" } },
        { label: "🔍 PR コード監査 #066（認証のログ出力）に挑戦", action: { kind: "audit", id: "066" } },
        { label: "🔍 PR コード監査 #083（パスワード再設定）に挑戦", action: { kind: "audit", id: "083" } },
      ],
    },
  },
};

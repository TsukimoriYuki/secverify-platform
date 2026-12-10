import type { AttackFlow } from "@/data/attackFlowTypes";

/** 動く攻撃フロー図解（第 3 弾：導入・基礎 s00 / f01〜f05、卒業総合演習 s30、ステージ 0-1 / 1-2）。すべて架空のダミー。 */
const A = { id: "attacker", icon: "😈", label: "悪意ある攻撃者" };

export const FLOWS_EXT_3: Record<string, AttackFlow> = {
  s00: {
    id: "s00",
    title: "隠し項目の書き換え：見えない値も、利用者のもの",
    actors: [
      A,
      { id: "browser", icon: "🌐", label: "ブラウザ", sub: "開発者ツールで編集できる" },
      { id: "server", icon: "🖥️", label: "サーバー", sub: "会員登録 API" },
    ],
    attack: [
      { from: "server", to: "browser", chip: "<input hidden role=user>", text: "登録フォームに、画面に出ない隠し項目（role=user）が入って届きます。" },
      { from: "attacker", to: "browser", chip: "role: user → admin", text: "開発者ツールで、隠し項目の値を admin に書き換えます。見えないだけで、触れます。" },
      { from: "browser", to: "server", chip: "POST role=admin", text: "書き換えた値が、そのまま、サーバーへ送られます。" },
      { from: "server", to: "browser", chip: "201 role: admin", text: "サーバーが送られた値を信じ、管理者として登録してしまいます。" },
    ],
    defense: [
      { from: "attacker", to: "server", chip: "POST role=admin", text: "同じように、role=admin を付けて送ります。" },
      { from: "server", to: "server", chip: "許可リストで受け取り", text: "受け取る項目を email・password だけに限定し、role は、受け取りません。" },
      { from: "server", to: "attacker", chip: "role は無視", text: "権限は、サーバー側で user と決めて保存します。", blocked: true },
      { from: "server", to: "browser", chip: "201 role: user", text: "正規の登録は、一般会員として、安全に完了します。" },
    ],
  },
  f01: {
    id: "f01",
    title: "HTTP：ヘッダの自己申告を信じてはいけない",
    actors: [
      A,
      { id: "gw", icon: "🚪", label: "入口（プロキシ）", sub: "外からの値を整える" },
      { id: "api", icon: "🖥️", label: "管理 API" },
    ],
    attack: [
      { from: "attacker", to: "api", chip: "GET /admin/users", text: "ログインしないで、管理者用の API を呼びます。最初は、拒否される場面です。" },
      { from: "attacker", to: "attacker", chip: "X-Role: admin を追記", text: "リクエストのヘッダは、送る側が自由に書けます。自分で「管理者」と名乗ります。" },
      { from: "attacker", to: "api", chip: "X-Role: admin", text: "名乗りを付けたリクエストが、API に届きます。" },
      { from: "api", to: "attacker", chip: "200 全ユーザー一覧", text: "API が、自己申告のヘッダを信じて、一覧を返してしまいます。" },
    ],
    defense: [
      { from: "attacker", to: "gw", chip: "X-Role: admin", text: "同じ名乗りを付けて、入口に送ります。" },
      { from: "gw", to: "gw", chip: "外部の X-Role を削除", text: "入口で、外から来た内部用ヘッダを、すべて削除します。" },
      { from: "gw", to: "api", chip: "セッション Cookie のみ", text: "API には、署名つきのセッションだけが渡ります。" },
      { from: "api", to: "attacker", chip: "401 / 403", text: "セッションを検証し、権限がなければ、拒否します。", blocked: true },
    ],
  },
  f02: {
    id: "f02",
    title: "DNS の書き換え：本物の名前が、偽のサーバーにつながる",
    actors: [
      A,
      { id: "user", icon: "🧑‍💻", label: "利用者のブラウザ" },
      { id: "dns", icon: "📒", label: "偽の DNS（カフェ Wi-Fi）" },
      { id: "fake", icon: "🎭", label: "偽のログインページ" },
    ],
    attack: [
      { from: "user", to: "dns", chip: "bank.example.test は？", text: "利用者が、ブックマークの http:// の URL を開き、名前を問い合わせます。" },
      { from: "dns", to: "user", chip: "203.0.113.66", text: "偽の DNS が、攻撃者のサーバーの IP アドレスを返します。" },
      { from: "user", to: "fake", chip: "http: パスワード送信", text: "http は相手を確かめないので、そのまま、ログイン情報を送ります。" },
      { from: "fake", to: "attacker", chip: "認証情報を保存", text: "偽のページが、パスワードを、攻撃者に渡します。" },
    ],
    defense: [
      { from: "user", to: "dns", chip: "https://bank…", text: "ブックマークが https:// で、HSTS で、常に https と記憶されています。" },
      { from: "dns", to: "user", chip: "203.0.113.66", text: "DNS は、同じように、偽の IP を返します。" },
      { from: "user", to: "fake", chip: "TLS 証明書を確認", text: "ブラウザが、接続先の証明書が、本物の名前のものかを確かめます。" },
      { from: "fake", to: "user", chip: "証明書エラー", text: "偽のサーバーは、本物の証明書を持たないので、接続が中止されます。", blocked: true },
    ],
  },
  f03: {
    id: "f03",
    title: "エンコードは暗号化ではない：Base64 のパスワード保存",
    actors: [
      A,
      { id: "app", icon: "🖥️", label: "アプリ" },
      { id: "db", icon: "🗄️", label: "データベース" },
    ],
    attack: [
      { from: "app", to: "db", chip: "base64(password)", text: "「暗号化したつもり」で、パスワードを Base64 に変換して保存します。" },
      { from: "attacker", to: "db", chip: "ダンプ流出", text: "脆弱性や設定ミスで、データベースの中身が、攻撃者の手に渡ります。" },
      { from: "attacker", to: "attacker", chip: "base64 -d", text: "Base64 は、鍵のいらない変換です。誰でも、一瞬で、元に戻せます。" },
      { from: "attacker", to: "app", chip: "本物のパスワードで侵入", text: "復元したパスワードで、本人としてログインされ、他のサービスにも使い回されます。" },
    ],
    defense: [
      { from: "app", to: "app", chip: "argon2id(pw + salt)", text: "ソルトを付けて、わざと遅い、元に戻せないハッシュに変えます。" },
      { from: "app", to: "db", chip: "$argon2id$…", text: "ハッシュ値だけを、保存します。パスワードそのものは、残りません。" },
      { from: "attacker", to: "db", chip: "ダンプ流出", text: "万一、流出しても、攻撃者が手にするのは、ハッシュ値だけです。" },
      { from: "attacker", to: "attacker", chip: "総当たりは、現実的でない", text: "ソルトと計算コストで、1 つずつの総当たりに、膨大な時間がかかります。", blocked: true },
    ],
  },
  f04: {
    id: "f04",
    title: "Cookie の盗難：HttpOnly がないと、スクリプトに読まれる",
    actors: [
      A,
      { id: "victim", icon: "🧑‍💻", label: "利用者のブラウザ", sub: "ログイン中" },
      { id: "site", icon: "💬", label: "掲示板サイト" },
    ],
    attack: [
      { from: "attacker", to: "site", chip: "<script>…</script>", text: "コメント欄に、悪意あるスクリプトを書き込みます。" },
      { from: "site", to: "victim", chip: "コメントを表示", text: "サイトが、コメントをそのまま表示し、利用者のブラウザで、スクリプトが動きます。" },
      { from: "victim", to: "attacker", chip: "document.cookie = sid", text: "HttpOnly がないので、スクリプトが、セッション ID を読み取り、攻撃者へ送ります。" },
      { from: "attacker", to: "site", chip: "Cookie: sid=…", text: "盗んだ sid を付けて、被害者になりすまして、サイトにアクセスします。" },
    ],
    defense: [
      { from: "attacker", to: "site", chip: "<script>…</script>", text: "同じように、スクリプトを書き込みます。" },
      { from: "site", to: "victim", chip: "出力をエスケープ", text: "出力時に、文字として表示し、スクリプトとしては、動かしません。" },
      { from: "victim", to: "victim", chip: "HttpOnly の Cookie", text: "万一、動いても、HttpOnly の Cookie は、スクリプトから読めません。" },
      { from: "victim", to: "attacker", chip: "sid は届かない", text: "セッション ID は、盗まれず、なりすましも、成立しません。", blocked: true },
    ],
  },
  f05: {
    id: "f05",
    title: "権限の設定ミス：誰でも読める .env",
    actors: [
      A,
      { id: "intern", icon: "👤", label: "同じサーバーの別ユーザー" },
      { id: "fs", icon: "📁", label: "/srv/app/.env", sub: "データベースの鍵" },
    ],
    attack: [
      { from: "attacker", to: "intern", chip: "別ユーザーの権限を取得", text: "別のアカウントの弱いパスワードなどから、同じサーバーに、入り込みます。" },
      { from: "intern", to: "fs", chip: "cat .env", text: "ファイルを開こうとします。" },
      { from: "fs", to: "intern", chip: "chmod 644：読める", text: "「その他」に読み取り権限があるので、中身が、そのまま返ります。" },
      { from: "intern", to: "attacker", chip: "DATABASE_URL を送信", text: "本番データベースへの鍵が、攻撃者に渡ります。" },
    ],
    defense: [
      { from: "attacker", to: "intern", chip: "別ユーザーの権限を取得", text: "同じように、別のアカウントに入り込みます。" },
      { from: "intern", to: "fs", chip: "cat .env", text: "同じように、ファイルを開こうとします。" },
      { from: "fs", to: "intern", chip: "chmod 600：Permission denied", text: "所有者（app ユーザー）以外には、読み取り権限がありません。", blocked: true },
      { from: "intern", to: "attacker", chip: "鍵は、渡らない", text: "被害は、そのアカウントの範囲に、とどまります。", blocked: true },
    ],
  },
  s30: {
    id: "s30",
    title: "インシデント初動：証拠を守るか、消すか",
    actors: [
      A,
      { id: "ops", icon: "🧑‍🔧", label: "対応担当者" },
      { id: "logs", icon: "🗂️", label: "サーバーログ" },
      { id: "csirt", icon: "🛡️", label: "CSIRT / 経営" },
    ],
    attack: [
      { from: "attacker", to: "logs", chip: "不正ログインの痕跡", text: "攻撃者は、侵入し、ログに、時刻と IP アドレスを残しています。" },
      { from: "ops", to: "logs", chip: "rm auth.log", text: "慌てた担当者が、「きれいにしよう」と、ログを消します。" },
      { from: "csirt", to: "ops", chip: "いつ・何を？", text: "後日、経営が、侵入の時刻と、被害の範囲を、質問します。" },
      { from: "ops", to: "csirt", chip: "分かりません", text: "証拠がないので、説明できず、再発防止策も、作れません。" },
    ],
    defense: [
      { from: "attacker", to: "logs", chip: "不正ログインの痕跡", text: "同じように、ログに痕跡が残ります。" },
      { from: "ops", to: "logs", chip: "cp -a ＋ sha256sum", text: "担当者は、まず、ログをコピーして、ハッシュ値を記録します（保全）。" },
      { from: "ops", to: "attacker", chip: "セッション失効・遮断", text: "証拠を守ったうえで、封じ込め（失効・遮断）を行います。", blocked: true },
      { from: "ops", to: "csirt", chip: "タイムライン＋根拠", text: "ログの根拠つきで、被害範囲と再発防止策を、報告書にまとめます。" },
    ],
  },
  "stage-0-1": {
    id: "stage-0-1",
    title: "価格改ざん：クライアントの金額を信じる",
    actors: [
      A,
      { id: "browser", icon: "🌐", label: "ブラウザ", sub: "購入画面" },
      { id: "api", icon: "🖥️", label: "購入 API" },
      { id: "master", icon: "🏷️", label: "商品マスタ", sub: "正しい価格" },
    ],
    attack: [
      { from: "browser", to: "attacker", chip: "amount: 9800", text: "購入ボタンが、画面の金額を、リクエストに載せて送ろうとします。" },
      { from: "attacker", to: "attacker", chip: "9800 → 1", text: "送信の直前に、開発者ツールやプロキシで、金額を 1 円に書き換えます。" },
      { from: "attacker", to: "api", chip: "{ amount: 1 }", text: "書き換えた金額が、そのまま購入 API に届きます。" },
      { from: "api", to: "attacker", chip: "paid: 1 円", text: "API が、金額を信じて、1 円で決済します。" },
    ],
    defense: [
      { from: "attacker", to: "api", chip: "{ courseId, amount: 1 }", text: "同じように、金額を書き換えて送ります。" },
      { from: "api", to: "master", chip: "courseId の価格は？", text: "API は、amount を使わず、商品 ID から、マスタの価格を引きます。" },
      { from: "master", to: "api", chip: "9800 円", text: "マスタから、正しい価格が返ります。" },
      { from: "api", to: "attacker", chip: "9800 円で請求", text: "書き換えは、無視され、正しい金額で請求されます。", blocked: true },
    ],
  },
  "stage-1-2": {
    id: "stage-1-2",
    title: "秘密鍵の露出：NEXT_PUBLIC_ はブラウザに届く",
    actors: [
      A,
      { id: "build", icon: "🏗️", label: "ビルド", sub: "環境変数を埋め込む" },
      { id: "cdn", icon: "🌍", label: "公開サイト（JS）" },
      { id: "pay", icon: "💳", label: "決済サービス" },
    ],
    attack: [
      { from: "build", to: "cdn", chip: "NEXT_PUBLIC_…=sk_live", text: "NEXT_PUBLIC_ 付きの変数が、ブラウザ向けの JavaScript に、埋め込まれます。" },
      { from: "attacker", to: "cdn", chip: "GET main.js", text: "攻撃者が、公開されている JavaScript を、ダウンロードします。" },
      { from: "attacker", to: "attacker", chip: "grep sk_live", text: "文字列を検索するだけで、秘密鍵が見つかります。" },
      { from: "attacker", to: "pay", chip: "sk_live で API 呼び出し", text: "盗んだ秘密鍵で、返金・顧客情報の取得などを実行します。" },
    ],
    defense: [
      { from: "build", to: "cdn", chip: "公開鍵のみ", text: "ブラウザ向けには、公開してよい値（公開鍵）だけを、埋め込みます。" },
      { from: "attacker", to: "cdn", chip: "GET main.js", text: "同じように、JavaScript を、ダウンロードして調べます。" },
      { from: "attacker", to: "attacker", chip: "grep sk_live → 0 件", text: "秘密鍵は、含まれていないので、見つかりません。", blocked: true },
      { from: "cdn", to: "pay", chip: "/api 経由（サーバー側）", text: "決済は、サーバーの API が、サーバー専用の鍵で、行います。" },
    ],
  },
  "pr-audit": {
    id: "pr-audit",
    title: "コードレビュー：LGTM が、最後の関門",
    actors: [
      A,
      { id: "ai", icon: "🤖", label: "AI が書いた PR", sub: "動作確認済み" },
      { id: "reviewer", icon: "🧑‍💻", label: "レビュアー" },
      { id: "prod", icon: "🏭", label: "本番環境" },
    ],
    attack: [
      { from: "ai", to: "reviewer", chip: "SQL を文字列連結", text: "AI が、動くコードを書き、見た目も整った PR を出します。" },
      { from: "reviewer", to: "reviewer", chip: "動くから LGTM", text: "テストが通っているので、入力の出どころを、確認しないまま、承認します。" },
      { from: "reviewer", to: "prod", chip: "マージ・デプロイ", text: "脆弱なコードが、本番に入ります。" },
      { from: "attacker", to: "prod", chip: "q=x' OR '1'='1", text: "細工した検索キーワードで、全件のチケットが返ります。" },
    ],
    defense: [
      { from: "ai", to: "reviewer", chip: "SQL を文字列連結", text: "同じ PR が、出されます。" },
      { from: "reviewer", to: "reviewer", chip: "入力 → 処理 → 出力", text: "追加行について、外から来る値と、使われる先を、1 行ずつ確かめます。" },
      { from: "reviewer", to: "ai", chip: "パラメータ化に修正", text: "「q が命令に混ざっている」と指摘し、プレースホルダーへの修正を求めます。", blocked: true },
      { from: "attacker", to: "prod", chip: "x' OR '1'='1", text: "同じ入力は、ただの検索キーワードとして扱われ、結果は、0 件です。", blocked: true },
    ],
  },
  incident: {
    id: "incident",
    title: "ログ調査：失敗の数でなく、成功のあとを追う",
    actors: [
      A,
      { id: "log", icon: "🗂️", label: "アクセスログ" },
      { id: "ops", icon: "🧑‍🔧", label: "対応担当者" },
      { id: "acct", icon: "👤", label: "被害アカウント" },
    ],
    attack: [
      { from: "attacker", to: "acct", chip: "401 ×11（総当たり）", text: "攻撃者が、パスワードの総当たりを試し、ログに失敗が並びます。" },
      { from: "attacker", to: "acct", chip: "200 ログイン成功", text: "あるとき成功し、別の IP から、アカウントに入ります。" },
      { from: "ops", to: "log", chip: "失敗の多い IP を遮断", text: "担当者は、失敗が目立つ IP だけを遮断して、安心します。" },
      { from: "attacker", to: "acct", chip: "転送ルール・CSV 取得", text: "成功した経路は残ったままで、被害は、続きます。" },
    ],
    defense: [
      { from: "attacker", to: "acct", chip: "401 ×11 → 200", text: "同じ攻撃が、ログに残ります。" },
      { from: "ops", to: "log", chip: "成功の時刻を特定", text: "担当者は、401 の連続のあとの 200 を探し、時刻・IP・アカウントを特定します。" },
      { from: "ops", to: "log", chip: "そのあとの行動を追う", text: "成功した IP の、その後の操作を、時系列に並べます。" },
      { from: "ops", to: "attacker", chip: "遮断・失効・ルール解除", text: "遮断・セッション失効・転送ルールの解除を、セットで行います。", blocked: true },
    ],
  },
};

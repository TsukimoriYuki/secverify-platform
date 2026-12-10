import type { AttackFlow } from "@/data/attackFlowTypes";

/** 動く攻撃フロー図解（横展開分：OAuth / CORS・CSP / TLS / クラウド / サプライチェーン / パスワード保管）。すべて架空のダミー。 */
const A = { id: "attacker", icon: "😈", label: "悪意ある攻撃者" };

export const FLOWS_EXT: Record<string, AttackFlow> = {
  s14: {
    id: "s14",
    title: "OAuth：認可コードの横取りと PKCE",
    actors: [
      A,
      { id: "victim", icon: "🧑‍💻", label: "利用者のブラウザ" },
      { id: "app", icon: "📱", label: "SPA / モバイルアプリ", sub: "クライアント" },
      { id: "idp", icon: "🔑", label: "認可サーバー（IdP）" },
    ],
    attack: [
      { from: "victim", to: "idp", chip: "authorize?client_id=…", text: "利用者が「Google でログイン」を押し、認可サーバーへ移動して許可します。" },
      { from: "idp", to: "victim", chip: "redirect ?code=abc", text: "認可コードが、リダイレクト先の URL に載って戻ります。ここは通信路の途中で見える場所です。" },
      { from: "attacker", to: "victim", chip: "code=abc を横取り", text: "悪意あるアプリや履歴から、攻撃者が認可コードを盗み見ます。" },
      { from: "attacker", to: "idp", chip: "POST /token code=abc", text: "PKCE がないと、コードさえ持っていればトークンに交換できてしまいます。" },
    ],
    defense: [
      { from: "app", to: "idp", chip: "code_challenge=hash", text: "最初に、乱数 code_verifier のハッシュ（challenge）を認可サーバーへ渡しておきます。" },
      { from: "attacker", to: "idp", chip: "POST /token code=abc", text: "攻撃者が盗んだコードで交換を試みます。" },
      { from: "idp", to: "attacker", chip: "invalid_grant", text: "code_verifier を知らないので、ハッシュが合わず、拒否されます。", blocked: true },
      { from: "app", to: "idp", chip: "code + code_verifier", text: "正規のアプリだけが verifier を持っているので、トークンを受け取れます。" },
    ],
  },
  s19: {
    id: "s19",
    title: "CORS 設定ミス：他サイトが認証付きで読める",
    actors: [
      A,
      { id: "victim", icon: "🧑‍💻", label: "ログイン中の利用者", sub: "別タブで罠サイトを開く" },
      { id: "api", icon: "🖥️", label: "社内 API", sub: "Origin をそのまま許可" },
    ],
    attack: [
      { from: "attacker", to: "victim", chip: "evil.test を開かせる", text: "攻撃者の罠サイトを、ログイン中の利用者に開かせます。" },
      { from: "victim", to: "api", chip: "Origin: evil.test", text: "罠サイトの JavaScript が、認証情報つきで社内 API を呼びます。" },
      { from: "api", to: "victim", chip: "ACAO: evil.test + 認証可", text: "サーバーが Origin をそのまま許可して返すため、ブラウザは読み取りを許します。" },
      { from: "victim", to: "attacker", chip: "顧客データ JSON", text: "読み取った顧客データを、罠サイトが攻撃者のサーバーへ送ります。" },
    ],
    defense: [
      { from: "victim", to: "api", chip: "Origin: evil.test", text: "同じリクエストが、罠サイトから送られます。" },
      { from: "api", to: "api", chip: "許可オリジン一覧と照合", text: "許可するオリジンを固定の一覧にして、一致したものだけ許可します。ワイルドカードと認証情報は併用しません。" },
      { from: "api", to: "victim", chip: "ACAO なし", text: "許可ヘッダがないので、ブラウザは罠サイトに応答を読ませません。", blocked: true },
    ],
  },
  s08: {
    id: "s08",
    title: "TLS と中間者攻撃（MITM）",
    actors: [
      { id: "victim", icon: "🧑‍💻", label: "利用者（カフェの Wi-Fi）" },
      { id: "attacker", icon: "😈", label: "偽の Wi-Fi 機器", sub: "通信の途中に割り込む" },
      { id: "server", icon: "🏦", label: "Web サーバー" },
    ],
    attack: [
      { from: "victim", to: "attacker", chip: "http://bank.test", text: "利用者が「http://」で接続します。通信は暗号化されていません。" },
      { from: "attacker", to: "server", chip: "中継（盗み見）", text: "偽の機器が通信を中継しながら、内容をすべて見ています。" },
      { from: "server", to: "attacker", chip: "Set-Cookie: sid=…", text: "サーバーの応答も平文で、セッション Cookie が丸見えになります。" },
      { from: "attacker", to: "victim", chip: "改ざんした画面", text: "さらに、画面を書き換えて、偽のログイン画面を見せることもできます。" },
    ],
    defense: [
      { from: "victim", to: "attacker", chip: "https:// （HSTS）", text: "HSTS を覚えたブラウザは、必ず https で接続します。" },
      { from: "attacker", to: "server", chip: "暗号化された通信", text: "割り込んでも、中身は暗号化されていて読めません。" },
      { from: "attacker", to: "victim", chip: "偽の証明書", text: "偽の証明書を見せても、ブラウザが検証して警告します。", blocked: true },
    ],
  },
  s22: {
    id: "s22",
    title: "クラウド：公開バケットと過剰権限",
    actors: [
      A,
      { id: "bucket", icon: "🪣", label: "S3 バケット", sub: "顧客 CSV エクスポート" },
      { id: "iam", icon: "🔐", label: "IAM / アクセス設定" },
    ],
    attack: [
      { from: "attacker", to: "bucket", chip: "GET /exports/all.csv", text: "攻撃者が、バケットの URL にそのままアクセスします。認証は不要です。" },
      { from: "bucket", to: "iam", chip: "Principal: *", text: "ポリシーが「誰でも読める（Principal: *）」と設定されています。" },
      { from: "iam", to: "bucket", chip: "Allow", text: "過剰な許可が、そのまま通ります。" },
      { from: "bucket", to: "attacker", chip: "customers.csv", text: "全顧客のデータが、誰でもダウンロードできる状態でした。" },
    ],
    defense: [
      { from: "attacker", to: "bucket", chip: "GET /exports/all.csv", text: "同じアクセスが届きます。" },
      { from: "bucket", to: "iam", chip: "Block Public Access", text: "ブロックパブリックアクセスが有効で、公開ポリシーは設定できません。" },
      { from: "bucket", to: "attacker", chip: "403 AccessDenied", text: "必要な人には、期限つきの署名付き URL で渡します。", blocked: true },
    ],
  },
  s21: {
    id: "s21",
    title: "サプライチェーン：悪性パッケージの混入",
    actors: [
      A,
      { id: "registry", icon: "📦", label: "パッケージレジストリ" },
      { id: "ci", icon: "⚙️", label: "CI / ビルド環境", sub: "本番用の鍵を持つ" },
    ],
    attack: [
      { from: "attacker", to: "registry", chip: "lodahs@1.0.0", text: "攻撃者が、人気パッケージに似た名前の悪性パッケージを公開します。" },
      { from: "ci", to: "registry", chip: "npm install", text: "開発者の打ち間違いや、緩いバージョン指定で、そのパッケージが選ばれます。" },
      { from: "registry", to: "ci", chip: "postinstall.sh", text: "インストール時のスクリプトが、CI の中で自動実行されます。" },
      { from: "ci", to: "attacker", chip: "DEPLOY_KEY=…", text: "CI の環境変数に入っていた本番デプロイの鍵が、攻撃者へ送られます。" },
    ],
    defense: [
      { from: "ci", to: "registry", chip: "npm ci（lockfile）", text: "ロックファイルで、バージョンと整合性ハッシュを固定します。" },
      { from: "registry", to: "ci", chip: "integrity 不一致", text: "意図しないパッケージは、ハッシュが合わず取り込めません。", blocked: true },
      { from: "ci", to: "ci", chip: "--ignore-scripts", text: "スクリプトを無効にし、CI の権限も最小にして、被害を限定します。" },
    ],
  },
  s13: {
    id: "s13",
    title: "パスワード保管：漏れた DB から割られる",
    actors: [
      A,
      { id: "db", icon: "🗄️", label: "漏えいしたユーザー DB", sub: "パスワードのハッシュ" },
      { id: "cracker", icon: "💻", label: "攻撃者の計算機", sub: "GPU で総当たり" },
    ],
    attack: [
      { from: "attacker", to: "db", chip: "DB ダンプを入手", text: "SQL インジェクションなどで、ユーザーテーブルが流出しました。" },
      { from: "db", to: "attacker", chip: "5f4dcc3b… (MD5)", text: "パスワードは、ソルトなしの MD5 で保存されていました。" },
      { from: "attacker", to: "cracker", chip: "レインボーテーブル", text: "事前計算した表と照合します。MD5 は速いので、数秒で大半が一致します。" },
      { from: "cracker", to: "attacker", chip: "password123", text: "平文のパスワードが判明し、他サイトへの使い回しにも悪用されます。" },
    ],
    defense: [
      { from: "attacker", to: "db", chip: "DB ダンプを入手", text: "同じように流出したとします。" },
      { from: "db", to: "attacker", chip: "$argon2id$…salt…", text: "ユーザーごとのソルト付きの Argon2id で保存されています。" },
      { from: "attacker", to: "cracker", chip: "1 件ずつ総当たり", text: "ソルトがあるので表は使えず、1 件ごとに重い計算が必要です。" },
      { from: "cracker", to: "attacker", chip: "現実的でない時間", text: "意図的に遅く・メモリを多く使うので、割るコストが現実的でなくなります。", blocked: true },
    ],
  },
  s15: {
    id: "s15",
    title: "RLS なしの BaaS：条件を変えると全員分が見える",
    actors: [
      { id: "attacker", icon: "😈", label: "ログイン済みの一般ユーザー" },
      { id: "api", icon: "🔌", label: "BaaS の REST API", sub: "anon キーは公開" },
      { id: "db", icon: "🗄️", label: "notes テーブル", sub: "全ユーザーのメモ" },
    ],
    attack: [
      { from: "attacker", to: "api", chip: "user_id=neq.me", text: "ブラウザから、自分以外のメモを取得する条件に書き換えて送ります。" },
      { from: "api", to: "db", chip: "SELECT * FROM notes", text: "RLS がないので、DB は「誰が頼んだか」を見ずに、条件どおり実行します。" },
      { from: "db", to: "api", chip: "3,920 rows", text: "全員分のメモが、そのまま返ってきます。" },
      { from: "api", to: "attacker", chip: "他人の非公開メモ", text: "絞り込みをクライアントに任せていたため、他人のデータが読めました。" },
    ],
    defense: [
      { from: "attacker", to: "api", chip: "user_id=neq.me", text: "同じ条件のリクエストが届きます。" },
      { from: "api", to: "db", chip: "JWT → auth.uid()", text: "API は、検証済みの JWT の利用者 ID を DB へ渡します。" },
      { from: "db", to: "db", chip: "RLS: user_id = uid", text: "ポリシーが、本人の行だけを許可します。" },
      { from: "db", to: "attacker", chip: "0 rows", text: "条件を書き換えても、他人の行は返りません。", blocked: true },
    ],
  },
  s25: {
    id: "s25",
    title: "脅威モデリング：「社内だから安全」の崩れ方",
    actors: [
      A,
      { id: "pc", icon: "💻", label: "乗っ取られた社員 PC", sub: "社内ネットワーク内" },
      { id: "admin", icon: "🗂️", label: "管理 API", sub: "認証なし・ログなし" },
    ],
    attack: [
      { from: "attacker", to: "pc", chip: "フィッシングメール", text: "攻撃者が、社員の PC 1 台を、フィッシングで乗っ取ります。" },
      { from: "pc", to: "admin", chip: "GET /users/export", text: "乗っ取った PC は「社内」にいるので、管理 API へ到達できます。" },
      { from: "admin", to: "pc", chip: "認証なしで許可", text: "API は「社内だから」と、認証も権限の確認もしません。" },
      { from: "pc", to: "attacker", chip: "users.csv 8,214 名", text: "全従業員のデータが持ち出され、操作ログもないので、追跡もできません。" },
    ],
    defense: [
      { from: "pc", to: "admin", chip: "GET /users/export", text: "同じ PC から、同じリクエストが届きます。" },
      { from: "admin", to: "admin", chip: "認証・認可を毎回確認", text: "社内かどうかに関係なく、SSO と MFA、ロールを、毎回確認します（ゼロトラスト）。" },
      { from: "admin", to: "pc", chip: "401 + アラート", text: "未認証のアクセスは拒否され、監査ログとアラートが残ります。", blocked: true },
    ],
  },
  s27: {
    id: "s27",
    title: "PCAP から読み解く、データ持ち出しの流れ",
    actors: [
      { id: "attacker", icon: "😈", label: "外部の攻撃者サーバー", sub: "203.0.113.50" },
      { id: "web", icon: "🖥️", label: "侵害された Web サーバー", sub: "10.0.1.5" },
      { id: "analyst", icon: "🕵️", label: "調査担当（あなた）", sub: "PCAP を解析" },
    ],
    attack: [
      { from: "web", to: "attacker", chip: "DNS: update.evil.test", text: "Web サーバーが、見慣れないドメインを名前解決します。" },
      { from: "web", to: "attacker", chip: "POST /up (zip)", text: "深夜 3 時、外部 IP へ zip を POST し始めます。" },
      { from: "web", to: "attacker", chip: "48MB 転送完了", text: "約 48MB が送信されました。顧客データ一式に近い規模です。" },
    ],
    defense: [
      { from: "analyst", to: "web", chip: "tshark -Y dns", text: "まず DNS に絞り、普段と違う名前解決を探します。" },
      { from: "web", to: "analyst", chip: "IoC: 203.0.113.50", text: "不審な IP とドメインを、IoC として控えます。" },
      { from: "analyst", to: "attacker", chip: "ip.dst == 203.0.113.50", text: "その IP で絞ると、持ち出しの時刻と量が分かります。時系列にまとめます。", blocked: true },
    ],
  },
  s28: {
    id: "s28",
    title: "クラウド監査ログに残る「居座り」の痕跡",
    actors: [
      A,
      { id: "cloud", icon: "☁️", label: "クラウド API", sub: "IAM / S3" },
      { id: "log", icon: "📜", label: "監査ログ", sub: "CloudTrail など" },
    ],
    attack: [
      { from: "attacker", to: "cloud", chip: "CreateAccessKey", text: "盗んだ認証情報で、新しいアクセスキーを作り、侵入口を増やします。" },
      { from: "cloud", to: "log", chip: "src=198.51.100.7", text: "操作は、見慣れない IP から、深夜 3 時（JST）に行われ、ログに残ります。" },
      { from: "attacker", to: "cloud", chip: "GetObject x4812", text: "続けて、バケットのデータを大量に読み取ります。" },
    ],
    defense: [
      { from: "log", to: "log", chip: "検知ルール", text: "「通常と違う IP」「営業時間外」「キー作成」の組み合わせを、ルールにします。" },
      { from: "log", to: "cloud", chip: "キーを一時停止", text: "アラートに従い、該当のアクセスキーを自動または手動で停止します。", blocked: true },
      { from: "cloud", to: "attacker", chip: "403 InvalidAccessKey", text: "攻撃者のキーは使えなくなり、被害の拡大が止まります。" },
    ],
  },
  s29: {
    id: "s29",
    title: "インシデント初動：保全してから封じ込める",
    actors: [
      A,
      { id: "web", icon: "🖥️", label: "侵害された Web サーバー", sub: "攻撃者が常駐中" },
      { id: "csirt", icon: "🛡️", label: "CSIRT（対応チーム）" },
    ],
    attack: [
      { from: "csirt", to: "web", chip: "shutdown -h now", text: "焦って電源を落とします。攻撃者の通信は止まりますが…" },
      { from: "web", to: "web", chip: "メモリが消える", text: "メモリ上のプロセスや接続情報などの、揮発性の証拠が失われます。" },
      { from: "web", to: "csirt", chip: "原因：不明", text: "侵入経路も被害範囲も分からず、再発防止ができません。" },
    ],
    defense: [
      { from: "csirt", to: "web", chip: "ネットワーク隔離", text: "電源は維持したまま、ネットワークから切り離して、拡大を止めます。" },
      { from: "csirt", to: "web", chip: "メモリ・ログを保全", text: "メモリダンプとログを取り、SHA-256 を記録します。" },
      { from: "web", to: "attacker", chip: "通信を遮断", text: "攻撃者との通信が止まります。調査の材料も残っています。", blocked: true },
      { from: "csirt", to: "csirt", chip: "根絶 → 復旧 → 報告", text: "原因を断ってから復旧し、報告書と再発防止策をまとめます。" },
    ],
  },
};
